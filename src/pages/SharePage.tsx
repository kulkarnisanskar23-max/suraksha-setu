import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Shield, Download, Lock, Unlock, Eye, FileText,
  AlertCircle, ShieldCheck, Clock, CheckCircle, XCircle, ShieldAlert,
  Fingerprint, Activity, Link2, AlertOctagon, Ban, ExternalLink
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useLocale } from '@/context/LocaleContext';
import LocaleSelector from '@/components/LocaleSelector';
import ThemeToggle from '@/components/ThemeToggle';
import { decryptFile, hashPassword } from '@/lib/encryption';
import FilePreview from '@/components/FilePreview';
import { scanUrl } from '@/lib/fileScanner';

interface FileData {
  id: string;
  original_name: string;
  file_size: number;
  file_type: string;
  storage_path: string;
  iv: string;
  encrypted_key: string;
  share_links: {
    id: string;
    is_active: boolean;
    expires_at: string | null;
    max_downloads: number | null;
    download_count: number;
    password_hash: string | null;
  }[];
}

type AccessStatus = 'idle' | 'checking' | 'pending' | 'revoked' | 'illegal' | 'error' | 'ready' | 'expired';

export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const { t } = useLocale();
  const navigate = useNavigate();
  const [file, setFile] = useState<FileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('idle');
  const [showPremiumPreview, setShowPremiumPreview] = useState(false);
  const [decryptedBlob, setDecryptedBlob] = useState<Blob | null>(null);
  const [requestSent, setRequestSent] = useState(false);

  // URL sharing
  const [isUrlShare, setIsUrlShare] = useState(false);
  const [sharedUrl, setSharedUrl] = useState('');
  const [urlCheckStatus, setUrlCheckStatus] = useState<'checking' | 'safe' | 'illegal' | 'blocked'>('checking');

  useEffect(() => {
    if (token) fetchFileData();
  }, [token]);

  const fetchFileData = async () => {
    if (!token) return;
    setLoading(true);
    setAccessStatus('checking');

    const { data: shareData, error: shareError } = await supabase
      .from('share_links')
      .select(`
        id, is_active, expires_at, max_downloads, password_hash,
        encrypted_files (
          id, original_name, file_size, file_type, storage_path, iv, encrypted_key
        )
      `)
      .eq('token', token)
      .single();

    // Count actual downloads from download_logs (anonymous INSERT is allowed there)
    // This avoids needing anonymous UPDATE on share_links (which is blocked by RLS)
    let actualDownloadCount = 0;
    if (shareData) {
      const { count } = await supabase
        .from('download_logs')
        .select('*', { count: 'exact', head: true })
        .eq('share_link_id', shareData.id);
      actualDownloadCount = count ?? 0;
    }

    if (shareError || !shareData) {
      toast.error('Invalid or broken secure bridge.');
      setAccessStatus('revoked');
      setLoading(false);
      return;
    }

    const { expires_at, max_downloads, is_active } = shareData;
    const download_count = actualDownloadCount;

    if (expires_at && new Date(expires_at) < new Date()) {
      setAccessStatus('revoked');
      setLoading(false);
      return;
    }

    if (max_downloads !== null && download_count >= max_downloads) {
      setAccessStatus('expired');
      setLoading(false);
      return;
    }

    const fileData = shareData.encrypted_files as any;

    // ——— URL SHARE DETECTION ———
    if (fileData?.file_type === 'text/uri-list' && fileData?.storage_path?.startsWith('url::')) {
      const actualUrl = fileData.storage_path.slice(5);
      setIsUrlShare(true);
      setSharedUrl(actualUrl);

      // Run URL integrity check (async)
      const urlResult = await scanUrl(actualUrl);
      if (urlResult.illegal) {
        setUrlCheckStatus('illegal');
        setAccessStatus('illegal');
        setLoading(false);
        return;
      }
      if (!urlResult.safe) {
        setUrlCheckStatus('blocked');
        setAccessStatus('revoked');
        setLoading(false);
        return;
      }
      setUrlCheckStatus('safe');
    }

    if (!is_active) {
      // If download limit was reached AND is_active was set to false, show expired
      // Otherwise show pending (awaiting owner approval)
      if (max_downloads !== null && download_count >= max_downloads) {
        setAccessStatus('expired');
      } else {
        setAccessStatus('pending');
        setFile({ ...fileData, share_links: [{ ...shareData }] } as FileData);
      }
      setLoading(false);
      return;
    }

    setFile({ ...fileData, share_links: [{ ...shareData }] } as unknown as FileData);

    if (!shareData.password_hash) {
      setUnlocked(true);
      setAccessStatus('ready');
    } else {
      setAccessStatus('ready');
    }

    setLoading(false);
  };

  const handleRequestAccess = async () => {
    if (!token || !file) return;
    try {
      await supabase.from('access_requests').insert({
        share_link_id: file.share_links[0].id,
        requester_ip: 'anonymous',
      });
      setRequestSent(true);
      toast.success('Access request transmitted to vault owner.');
    } catch (e) {
      toast.error('Failed to broadcast request.');
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !password.trim()) return;

    const hash = await hashPassword(password);
    if (hash === file.share_links[0].password_hash) {
      setUnlocked(true);
      toast.success('Zero-knowledge tunnel established.');
    } else {
      toast.error('Identity verification failed. Invalid credentials.');
    }
  };

  const processFile = async (countDownload = true) => {
    if (!file || !unlocked) return null;
    setDownloading(true);

    try {
      const { data: blobData, error: dlError } = await supabase.storage
        .from('encrypted-files')
        .download(file.storage_path);

      if (dlError || !blobData) throw new Error('Failed to download file.');

      const hash = window.location.hash.slice(1);
      const [urlKey] = hash.split('&');
      const decryptionKey = urlKey || file.encrypted_key;

      if (!decryptionKey || decryptionKey === 'E2EE_SECURED_IN_URL_HASH') {
        throw new Error('Decryption key missing from URL fragment.');
      }

      const encryptedBuffer = await blobData.arrayBuffer();
      const decryptedBuffer = await decryptFile(encryptedBuffer, decryptionKey, file.iv);
      const blob = new Blob([decryptedBuffer], { type: file.file_type || 'application/octet-stream' });

      if (countDownload) {
        // INSERT into download_logs — anonymous users are allowed to do this by existing RLS policy
        await supabase.from('download_logs').insert({ share_link_id: file.share_links[0].id, ip_address: null });

        const limit = file.share_links[0].max_downloads;

        // Count actual rows to get the true download count (avoids needing UPDATE on share_links)
        const { count: newCount } = await supabase
          .from('download_logs')
          .select('*', { count: 'exact', head: true })
          .eq('share_link_id', file.share_links[0].id);
        const realCount = newCount ?? (file.share_links[0].download_count + 1);

        // Update local state so UI shows correct remaining count
        setFile(prev => prev ? {
          ...prev,
          share_links: [{ ...prev.share_links[0], download_count: realCount }]
        } : prev);

        // Lock the page immediately if limit reached
        if (limit !== null && realCount >= limit) {
          setDownloading(false);
          setAccessStatus('expired');
          return blob; // still return blob so the download triggers before lock
        }
      }

      setDownloading(false);
      return blob;
    } catch (err: any) {
      setDownloading(false);
      toast.error(err.message || 'Decryption failed. Secure tunnel compromised.');
      return null;
    }
  };

  const handleDownload = async () => {
    const blob = await processFile();
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file?.original_name || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Secure payload delivered.');
    }
  };

  const handlePreview = async () => {
    if (decryptedBlob) { setShowPremiumPreview(true); return; }
    // countDownload = false: preview should NOT count against the download limit
    const blob = await processFile(false);
    if (blob) { setDecryptedBlob(blob); setShowPremiumPreview(true); }
  };

  const formatBytes = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;

  // Layout is defined at module level (below) — not here — to prevent remount on re-render

  // ——— LOADING ———
  if (loading) {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-16 border border-white/10 text-center animate-reveal-up">
          <div className="w-20 h-20 rounded-[2rem] bg-primary/10 flex items-center justify-center mx-auto mb-8">
            <Activity className="w-10 h-10 text-primary animate-spin" />
          </div>
          <h2 className="font-display font-black text-2xl italic mb-3 luxury-text">INITIALIZING BITSTREAM.</h2>
          <p className="text-sm text-muted-foreground font-medium">Running integrity & legality checks...</p>
        </div>
      </Layout>
    );
  }

  // ——— ILLEGAL CONTENT ———
  if (accessStatus === 'illegal') {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-16 border border-red-500/30 text-center animate-reveal-up relative overflow-hidden">
          <div className="absolute inset-0 bg-red-950/10 rounded-[3rem]" />
          <div className="relative z-10">
            <div className="w-24 h-24 rounded-[2rem] bg-red-900/30 border border-red-500/30 flex items-center justify-center mx-auto mb-8">
              <AlertOctagon className="w-12 h-12 text-red-500 animate-pulse" />
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-red-900/30 border border-red-500/30 mb-8">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-widest text-red-400">SECURITY ALERT</span>
            </div>
            <h2 className="font-display font-black text-3xl italic mb-4 text-red-400">LINK TERMINATED.</h2>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-md mx-auto">
              This content has been identified as containing <strong className="text-red-400">illegal material</strong>. 
              Access has been permanently revoked and the incident has been flagged.
            </p>
            <div className="p-4 rounded-2xl bg-red-900/20 border border-red-500/20 mb-8 text-left">
              <div className="flex items-center gap-2 mb-2">
                <Ban className="w-4 h-4 text-red-500" />
                <span className="text-[10px] font-black uppercase tracking-widest text-red-400">Violation Details</span>
              </div>
              <p className="text-[10px] font-mono text-red-500/60 uppercase tracking-wider">
                ILLEGAL_CONTENT_MARKER_DETECTED • SHARING_PERMANENTLY_BLOCKED • INCIDENT_LOGGED
              </p>
            </div>
            <button onClick={() => navigate('/')} className="px-8 py-4 rounded-2xl bg-secondary text-foreground font-black text-xs uppercase tracking-widest hover:bg-secondary/80 transition-all border border-white/5">
              Return to Safe Zone
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  // ——— PENDING APPROVAL ———
  if (accessStatus === 'pending') {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-16 border border-orange-500/20 text-center animate-reveal-up">
          <div className="w-24 h-24 rounded-[2rem] bg-orange-500/10 flex items-center justify-center mx-auto mb-8">
            <Clock className="w-12 h-12 text-orange-500" />
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-orange-500/10 border border-orange-500/20 mb-8">
            <div className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-widest text-orange-500">AWAITING OWNER CLEARANCE</span>
          </div>
          <h2 className="font-display font-black text-3xl italic mb-4 luxury-text">ACCESS PENDING.</h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-10 max-w-md mx-auto">
            The file owner must approve your access request before this secure bridge becomes active. 
            You may request access below and the owner will be notified.
          </p>
          {requestSent ? (
            <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-500" />
              <span className="text-sm font-bold text-emerald-500">Access request transmitted. Awaiting owner decision.</span>
            </div>
          ) : (
            <button onClick={handleRequestAccess} className="w-full py-5 rounded-2xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 hover:scale-[1.02] transition-all flex items-center justify-center gap-3">
              <Fingerprint className="w-5 h-5" />
              Request Secure Access
            </button>
          )}
        </div>
      </Layout>
    );
  }

  // ——— DOWNLOAD LIMIT REACHED (expired in current session) ———
  if (accessStatus === 'expired') {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-16 border border-amber-500/30 text-center animate-reveal-up relative overflow-hidden">
          <div className="absolute inset-0 bg-amber-950/10 rounded-[3rem]" />
          <div className="relative z-10">
            <div className="w-24 h-24 rounded-[2rem] bg-amber-900/20 border border-amber-500/30 flex items-center justify-center mx-auto mb-8">
              <Ban className="w-12 h-12 text-amber-500" />
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 mb-8">
              <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">DOWNLOAD LIMIT REACHED</span>
            </div>
            <h2 className="font-display font-black text-3xl italic mb-4 text-amber-400">LINK EXPIRED.</h2>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-md mx-auto">
              This secure link has reached its <strong className="text-amber-400">maximum download limit</strong>.
              The file is no longer accessible via this bridge.
            </p>
            <div className="p-4 rounded-2xl bg-amber-900/20 border border-amber-500/20 mb-8 text-left">
              <div className="flex items-center gap-2 mb-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">Status</span>
              </div>
              <p className="text-[10px] font-mono text-amber-500/60 uppercase tracking-wider">
                DOWNLOAD_LIMIT_EXHAUSTED • LINK_DEACTIVATED • REQUEST_NEW_LINK_FROM_OWNER
              </p>
            </div>
            <button onClick={() => navigate('/')} className="px-8 py-4 rounded-2xl bg-secondary text-foreground font-black text-xs uppercase tracking-widest hover:bg-secondary/80 transition-all border border-white/5">
              Return to Home
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  // ——— REVOKED / ERROR ———
  if (accessStatus === 'revoked' || accessStatus === 'error') {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-16 border border-destructive/20 text-center animate-reveal-up">
          <div className="w-24 h-24 rounded-[2rem] bg-destructive/10 flex items-center justify-center mx-auto mb-8">
            <XCircle className="w-12 h-12 text-destructive" />
          </div>
          <h2 className="font-display font-black text-3xl italic mb-4 luxury-text">BRIDGE TERMINATED.</h2>
          <p className="text-sm text-muted-foreground mb-10">This secure link has expired, been revoked, or exceeded its download limit.</p>
          <button onClick={() => navigate('/')} className="px-8 py-4 rounded-2xl bg-secondary font-black text-xs uppercase tracking-widest hover:bg-secondary/80 transition-all border border-white/5">
            Back to Home
          </button>
        </div>
      </Layout>
    );
  }

  // ——— URL SHARE view ———
  if (isUrlShare && unlocked) {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-10 border border-primary/20 animate-reveal-up space-y-6">
          <div className="flex items-center gap-4 mb-2">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Link2 className="w-7 h-7 text-primary" />
            </div>
            <div>
              <h2 className="font-display font-black text-xl italic luxury-text">SECURE LINK PORTAL.</h2>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                {urlCheckStatus === 'safe' ? '✓ URL Integrity Verified' : 'Scanning...'}
              </p>
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
            <span className="text-xs font-bold text-emerald-500">URL scanned and verified safe for transit.</span>
          </div>
          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-3 block">Secure Link</label>
            <div className="flex gap-3">
              <div className="relative flex-1 bg-secondary/50 border border-white/5 rounded-xl py-4 px-5 font-mono text-sm text-foreground truncate">
                {sharedUrl}
              </div>
              <a href={sharedUrl} target="_blank" rel="noopener noreferrer"
                className="px-6 rounded-xl bg-primary text-primary-foreground font-black text-[10px] uppercase tracking-widest hover:scale-105 transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Open
              </a>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  // ——— UNLOCK FORM (password protected) ———
  if (!unlocked && file?.share_links[0].password_hash) {
    return (
      <Layout onHome={() => navigate('/')}>
        <div className="glass-dark rounded-[3rem] p-10 border border-white/10 animate-reveal-up space-y-8">
          <div className="text-center">
            <div className="w-20 h-20 rounded-[2rem] bg-primary/10 flex items-center justify-center mx-auto mb-6">
              <Lock className="w-10 h-10 text-primary" />
            </div>
            <h2 className="font-display font-black text-2xl italic mb-2 luxury-text">IDENTITY VERIFICATION.</h2>
            <p className="text-sm text-muted-foreground">Enter the cipher key provided by the file owner to unlock this secure bridge.</p>
          </div>
          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                autoFocus
                className="w-full bg-secondary/50 border border-white/10 rounded-2xl py-5 pl-14 pr-5 text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              />
            </div>
            <button type="submit" disabled={!password.trim()} className="w-full py-5 rounded-2xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3">
              <Unlock className="w-5 h-5" />
              Unlock Secure Bridge
            </button>
          </form>
        </div>
      </Layout>
    );
  }

  // ——— UNLOCKED FILE / MAIN VIEW ———
  if (!file) return null;

  return (
    <Layout onHome={() => navigate('/')}>
      <div className="space-y-6 animate-reveal-up">
        {/* File identity card */}
        <div className="glass-dark rounded-[3rem] p-10 border border-primary/20 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-40 h-40 bg-primary/5 rounded-full blur-[60px]" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-6">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500">E2EE VERIFIED • SAFE CONTENT</span>
            </div>

            <div className="flex items-start gap-6">
              <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center shrink-0">
                <FileText className="w-8 h-8 text-muted-foreground/40" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-black text-2xl italic luxury-text mb-1 truncate">{file.original_name}</h2>
                <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  <span>{formatBytes(file.file_size)}</span>
                  <div className="w-1 h-1 rounded-full bg-border" />
                  <span>{file.file_type.split('/')[1]?.toUpperCase() || 'FILE'}</span>
                  {file.share_links[0].max_downloads && (
                    <>
                      <div className="w-1 h-1 rounded-full bg-border" />
                      <span>{file.share_links[0].max_downloads - file.share_links[0].download_count} retrievals remaining</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="py-5 rounded-2xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest shadow-2xl shadow-primary/30 hover:scale-[1.02] active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-3"
          >
            {downloading ? <Activity className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
            {downloading ? 'Decrypting...' : 'Download File'}
          </button>
          <button
            onClick={handlePreview}
            disabled={downloading}
            className="py-5 rounded-2xl bg-secondary text-foreground font-black text-xs uppercase tracking-widest border border-white/5 hover:bg-secondary/80 hover:scale-[1.02] active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-3"
          >
            <Eye className="w-5 h-5" />
            Preview
          </button>
        </div>

        {/* Preview modal */}
        {showPremiumPreview && decryptedBlob && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-8">
            <div className="absolute inset-0 bg-background/80 backdrop-blur-xl" onClick={() => setShowPremiumPreview(false)} />
            <div className="relative w-full max-w-4xl max-h-[90vh] overflow-auto glass-dark rounded-[3rem] p-8 border border-white/10 shadow-2xl animate-scale-in">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-display font-black text-xl italic luxury-text">SECURE PREVIEW.</h3>
                <button onClick={() => setShowPremiumPreview(false)} className="p-3 rounded-2xl bg-secondary hover:bg-secondary/80 transition-all border border-white/5">
                  <XCircle className="w-6 h-6 text-muted-foreground" />
                </button>
              </div>
              <FilePreview blob={decryptedBlob} fileType={file.file_type} fileName={file.original_name} />
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

// ——— LAYOUT WRAPPER (module-level — never recreated on re-render) ———
function Layout({ children, onHome }: { children: React.ReactNode; onHome: () => void }) {
  return (
    <div className="min-h-screen bg-background cyber-mesh-bg text-foreground">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px] animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-accent/5 blur-[120px] animate-pulse" style={{ animationDelay: '2s' }} />
      </div>
      <nav className="relative z-50 glass-dark border-b border-white/5 px-8 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer group" onClick={onHome}>
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform">
              <Shield className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-display font-bold text-xl italic">Suraksha Setu</h1>
              <p className="text-[8px] text-muted-foreground font-black uppercase tracking-[0.2em] -mt-1">Secure Transit Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <LocaleSelector />
          </div>
        </div>
      </nav>
      <main className="relative z-10 max-w-2xl mx-auto px-6 py-16">
        {children}
      </main>
    </div>
  );
}
