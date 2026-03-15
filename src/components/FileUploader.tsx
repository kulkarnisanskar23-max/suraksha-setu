import { useState, useRef, useCallback } from 'react';
import {
  Upload, File, AlertTriangle, CheckCircle, Loader2, X, Shield, Clock,
  Hash, Lock, Fingerprint, Activity, ShieldCheck, Zap, ShieldAlert,
  Link2, Ban, AlertOctagon
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { encryptFile } from '@/lib/encryption';
import { scanFile, scanUrl } from '@/lib/fileScanner';
import { scanImageForNudity } from '@/lib/nsfwScanner';
import { hashPassword } from '@/lib/encryption';
import { playSiren } from '@/lib/audioEffects';
import { setRecipientPermissions, encodePermissions } from '@/lib/localPermissions';
import { toast } from 'sonner';

type ExpiryOption = '10min' | '1hour' | '24hours' | 'never';
type ScanStatusType = 'idle' | 'scanning' | 'safe' | 'blocked' | 'illegal';
type ActiveTab = 'file' | 'link';

const EXPIRY_OPTIONS: { value: ExpiryOption; label: string }[] = [
  { value: '10min', label: '10 Min' },
  { value: '1hour', label: '1 Hour' },
  { value: '24hours', label: '24 Hours' },
  { value: 'never', label: 'Infinite' },
];

function getExpiryDate(option: ExpiryOption): Date | null {
  const now = new Date();
  switch (option) {
    case '10min': return new Date(now.getTime() + 10 * 60 * 1000);
    case '1hour': return new Date(now.getTime() + 60 * 60 * 1000);
    case '24hours': return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    default: return null;
  }
}

interface UploadResult {
  shareUrl: string;
  token: string;
  type: 'file' | 'link';
}

interface FileUploaderProps {
  onUploadComplete?: () => void;
}

export default function FileUploader({ onUploadComplete }: FileUploaderProps) {
  const { user } = useAuth();
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<ActiveTab>('file');

  // File state
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [scanStatus, setScanStatus] = useState<ScanStatusType>('idle');
  const [scanMessage, setScanMessage] = useState('');

  // Link state
  const [linkInput, setLinkInput] = useState('');
  const [linkScanStatus, setLinkScanStatus] = useState<ScanStatusType>('idle');
  const [linkScanMessage, setLinkScanMessage] = useState('');

  // Shared settings
  const [password, setPassword] = useState('');
  const [expiry, setExpiry] = useState<ExpiryOption>('24hours');
  const [maxDownloads, setMaxDownloads] = useState<string>('');
  const [requiresApproval, setRequiresApproval] = useState(true); // default ON for security
  const [allowEditing, setAllowEditing] = useState(false);
  const [allowViewing, setAllowViewing] = useState(true);
  const [allowDownloading, setAllowDownloading] = useState(true);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [uploadError, setUploadError] = useState(false);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ——— FILE SCANNING ———
  const processFile = useCallback(async (file: File) => {
    setSelectedFile(file);
    setScanStatus('scanning');
    setScanMessage('HEURISTIC ANALYSIS IN PROGRESS...');
    setResult(null);
    setUploadError(false);

    const scanResult = await scanFile(file);

    if (scanResult.illegal) {
      setScanStatus('illegal');
      setScanMessage(`ILLEGAL CONTENT DETECTED — SHARING BLOCKED. ${scanResult.reason || ''}`);
      playSiren();
      if (user) {
        try {
          await supabase.from('security_logs').insert({
            user_id: user.id,
            file_name: file.name,
            threat_count: scanResult.threatCount,
            threat_details: scanResult.threats,
          });
        } catch { /* table may not exist yet */ }
        onUploadComplete?.();
      }
      return;
    }

    if (!scanResult.safe) {
      setScanStatus('blocked');
      setScanMessage(scanResult.reason || 'SECURITY BREACH PREVENTED.');
      playSiren();
      if (user) {
        try {
          await supabase.from('security_logs').insert({
            user_id: user.id,
            file_name: file.name,
            threat_count: scanResult.threatCount,
            threat_details: scanResult.threats,
          });
        } catch { /* table may not exist yet */ }
        onUploadComplete?.();
      }
      return;
    }

    const nudityResult = await scanImageForNudity(file);
    if (!nudityResult.safe) {
      setScanStatus('blocked');
      setScanMessage(nudityResult.reason || 'RESTRICTED VISUAL CONTENT DETECTED.');
      playSiren();
      if (user) {
        try {
          await supabase.from('security_logs').insert({
            user_id: user.id,
            file_name: file.name,
            threat_count: 1,
            threat_details: [nudityResult.reason || 'Adult content detected'],
          });
        } catch { /* table may not exist yet */ }
        onUploadComplete?.();
      }
      return;
    }

    setScanStatus('safe');
    setScanMessage('INTEGRITY VERIFIED. READY FOR SECURE TRANSIT.');
    toast.success('File integrity verified.');
  }, [user, onUploadComplete]);

  // ——— LINK SCANNING ———
  const scanLink = useCallback(() => {
    if (!linkInput.trim()) return;
    setLinkScanStatus('scanning');
    setLinkScanMessage('SCANNING URL FOR THREATS...');

    // Small artificial delay for UX + async fetch
    setTimeout(async () => {
      try {
        const result = await scanUrl(linkInput.trim());

      if (result.illegal) {
        setLinkScanStatus('illegal');
        setLinkScanMessage(`ILLEGAL LINK DETECTED — CANNOT BE SHARED. ${result.reason || ''}`);
        playSiren();
        toast.error('Illegal URL detected. This link cannot be shared.');
        return;
      }

      if (!result.safe) {
        setLinkScanStatus('blocked');
        setLinkScanMessage(result.reason || 'SUSPICIOUS URL PATTERN DETECTED.');
        toast.error('Unsafe URL detected. Sharing blocked.');
        return;
      }

      setLinkScanStatus('safe');
      setLinkScanMessage('URL INTEGRITY VERIFIED. READY TO SECURE.');
      toast.success('URL verified and safe to share.');
      } catch (err) {
        console.error("Link scan error", err);
        setLinkScanStatus('blocked');
        setLinkScanMessage('ERROR SCANNING URL.');
        toast.error('Failed to scan URL due to an error.');
      }
    }, 1200);
  }, [linkInput]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleTabSwitch = (tab: ActiveTab) => {
    setActiveTab(tab);
    setResult(null);
    setUploadError(false);
    setScanStatus('idle');
    setScanMessage('');
    setLinkScanStatus('idle');
    setLinkScanMessage('');
    setSelectedFile(null);
    setLinkInput('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ——— FILE UPLOAD ———
  const handleUpload = async () => {
    if (!selectedFile || !user || scanStatus !== 'safe' || !password.trim()) return;

    setUploading(true);
    setUploadProgress(10);

    try {
      setUploadProgress(20);
      const { encryptedData, iv, keyStr } = await encryptFile(selectedFile);
      setUploadProgress(50);

      const encryptedFileName = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.enc`;
      const encryptedBlob = new Blob([encryptedData], { type: 'application/octet-stream' });

      const { error: storageError } = await supabase.storage
        .from('encrypted-files')
        .upload(encryptedFileName, encryptedBlob);

      if (storageError) throw new Error(`STORAGE_FAILED: ${storageError.message}`);
      setUploadProgress(70);

      const { data: fileRecord, error: dbError } = await supabase
        .from('encrypted_files')
        .insert({
          user_id: user.id,
          original_name: selectedFile.name,
          encrypted_name: encryptedFileName,
          file_size: selectedFile.size,
          file_type: selectedFile.type || 'application/octet-stream',
          storage_path: encryptedFileName,
          iv,
          encrypted_key: 'E2EE_SECURED_IN_URL_HASH',
        })
        .select()
        .single();

      if (dbError) throw new Error(`DB_FILES_FAILED: ${dbError.message}`);
      setUploadProgress(85);

      const expiryDate = getExpiryDate(expiry);
      const passwordHash = password ? await hashPassword(password) : null;
      const maxDl = maxDownloads ? parseInt(maxDownloads) : null;

      const { data: shareLink, error: shareError } = await supabase
        .from('share_links')
        .insert({
          file_id: fileRecord.id,
          user_id: user.id,
          password_hash: passwordHash,
          expires_at: expiryDate?.toISOString() || null,
          max_downloads: maxDl,
          is_active: !requiresApproval,
        })
        .select()
        .single();

      if (shareError) throw new Error(`DB_SHARE_FAILED: ${shareError.message}`);

      setRecipientPermissions(fileRecord.id, {
        canView: allowViewing,
        canDownload: allowDownloading,
        canEdit: allowEditing,
      });

      setUploadProgress(100);

      const permsStr = encodePermissions({ canView: allowViewing, canDownload: allowDownloading, canEdit: allowEditing });
      const shareUrl = `${window.location.origin}/share/${shareLink.token}#${keyStr}&${permsStr}`;
      setResult({ shareUrl, token: shareLink.token, type: 'file' });
      toast.success(requiresApproval ? 'Secure link created. Awaiting your approval.' : 'Zero-knowledge bridge established.');
      onUploadComplete?.();
    } catch (err: any) {
      console.error('Upload failed:', err);
      setUploadError(true);
      setScanMessage(err.message || 'TRANSMISSION FAILURE.');
      toast.error(`Upload failed: ${err.message || 'Unknown error'}`);
    } finally {
      setUploading(false);
    }
  };

  // ——— LINK SHARE ———
  const handleLinkShare = async () => {
    if (!user || linkScanStatus !== 'safe' || !password.trim() || !linkInput.trim()) return;

    setUploading(true);
    setUploadProgress(30);

    try {
      const expiryDate = getExpiryDate(expiry);
      const passwordHash = password ? await hashPassword(password) : null;
      const maxDl = maxDownloads ? parseInt(maxDownloads) : null;

      // Store URL as a "file" with type "url" for simplicity
      const { data: fileRecord, error: dbError } = await supabase
        .from('encrypted_files')
        .insert({
          user_id: user.id,
          original_name: linkInput.trim(),
          encrypted_name: `url_share_${Date.now()}`,
          file_size: 0,
          file_type: 'text/uri-list',
          storage_path: `url::${linkInput.trim()}`,
          iv: 'URL_NO_ENCRYPTION',
          encrypted_key: 'URL_SHARE',
        })
        .select()
        .single();

      if (dbError) throw new Error(`DB_LINK_FAILED: ${dbError.message}`);
      setUploadProgress(70);

      const { data: shareLink, error: shareError } = await supabase
        .from('share_links')
        .insert({
          file_id: fileRecord.id,
          user_id: user.id,
          password_hash: passwordHash,
          expires_at: expiryDate?.toISOString() || null,
          max_downloads: maxDl,
          is_active: !requiresApproval,
        })
        .select()
        .single();

      if (shareError) throw new Error(`DB_SHARE_FAILED: ${shareError.message}`);

      setUploadProgress(100);
      const shareUrl = `${window.location.origin}/share/${shareLink.token}`;
      setResult({ shareUrl, token: shareLink.token, type: 'link' });
      toast.success(requiresApproval ? 'Link secured. Awaiting your approval.' : 'Secure URL bridge established.');
      onUploadComplete?.();
    } catch (err: any) {
      console.error('Link share failed:', err);
      setUploadError(true);
      setLinkScanMessage(err.message || 'TRANSMISSION FAILURE.');
      toast.error(`Failed: ${err.message || 'Unknown error'}`);
    } finally {
      setUploading(false);
    }
  };

  const copyLink = () => {
    if (result) {
      navigator.clipboard.writeText(result.shareUrl);
      setCopied(true);
      toast.success('Secure link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const reset = () => {
    setSelectedFile(null);
    setScanStatus('idle');
    setScanMessage('');
    setResult(null);
    setUploadError(false);
    setPassword('');
    setExpiry('24hours');
    setMaxDownloads('');
    setUploadProgress(0);
    setRequiresApproval(true);
    setAllowEditing(false);
    setAllowViewing(true);
    setAllowDownloading(true);
    setLinkInput('');
    setLinkScanStatus('idle');
    setLinkScanMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isIllegalState = scanStatus === 'illegal' || linkScanStatus === 'illegal';
  const isBlockedState = scanStatus === 'blocked' || linkScanStatus === 'blocked';
  const currentSafe = activeTab === 'file' ? scanStatus === 'safe' : linkScanStatus === 'safe';

  // ——— SUCCESS VIEW ———
  if (result) {
    return (
      <div className="animate-reveal-up">
        <div className="glass-dark p-10 rounded-[2.5rem] border border-emerald-500/20 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-[60px]" />
          <div className="flex items-center gap-4 mb-8">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <CheckCircle className="w-7 h-7 text-emerald-500" />
            </div>
            <div>
              <h3 className="font-display font-black text-xl italic luxury-text">SECURE {result.type === 'file' ? 'FILE' : 'LINK'} DEPLOYMENT.</h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                {requiresApproval ? '⚠ Awaiting Owner Approval • Receiver cannot access yet' : 'E2EE Tunnel Active • Broadcast Ready'}
              </p>
            </div>
          </div>

          {requiresApproval && (
            <div className="mb-6 p-4 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0" />
              <p className="text-xs font-bold text-orange-400">
                The receiver cannot access this content until you approve the request from your Dashboard.
              </p>
            </div>
          )}

          <div className="space-y-6">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-3 ml-1">Secure Bridge Link</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/30" />
                  <input
                    readOnly
                    value={result.shareUrl}
                    className="w-full bg-secondary/50 border border-white/5 rounded-xl py-4 pl-12 pr-4 text-xs font-mono text-foreground focus:outline-none"
                  />
                </div>
                <button
                  onClick={copyLink}
                  className={`px-8 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${
                    copied ? 'bg-emerald-500 text-white' : 'bg-primary text-primary-foreground hover:scale-105 active:scale-95 shadow-lg shadow-primary/20'
                  }`}
                >
                  {copied ? 'Copied' : 'Extract'}
                </button>
              </div>
            </div>
            <button onClick={reset} className="w-full py-4 rounded-xl bg-secondary/50 hover:bg-secondary border border-white/5 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-all flex items-center justify-center gap-3">
              <Upload className="w-4 h-4" />
              Initiate New Transit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <input ref={fileInputRef} type="file" onChange={handleFileSelect} className="hidden" accept="*" />

      {/* ——— Tab Switcher ——— */}
      <div className="flex gap-2 p-1.5 rounded-2xl bg-secondary/50 border border-white/5">
        {([['file', 'Secure File', Upload], ['link', 'Secure Link', Link2]] as [ActiveTab, string, any][]).map(([tab, label, Icon]) => (
          <button
            key={tab}
            onClick={() => handleTabSwitch(tab)}
            className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${
              activeTab === tab ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/20' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ——— FILE TAB ——— */}
      {activeTab === 'file' && (
        <>
          {!selectedFile ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`group relative border-2 border-dashed rounded-[2.5rem] py-16 px-10 text-center cursor-pointer transition-all duration-500 ${
                dragOver ? 'border-primary bg-primary/5 shadow-2xl scale-[1.02]' : 'border-white/10 hover:border-primary/40 hover:bg-white/[0.02]'
              }`}
            >
              <div className="absolute inset-0 bg-gradient-to-tr from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-[2.5rem]" />
              <div className="relative z-10">
                <div className={`w-24 h-24 rounded-[2rem] mx-auto mb-8 flex items-center justify-center transition-all duration-500 ${
                  dragOver ? 'bg-primary text-primary-foreground scale-110 rotate-12 shadow-2xl' : 'bg-secondary text-muted-foreground group-hover:scale-105 group-hover:bg-primary/10 group-hover:text-primary'
                }`}>
                  {dragOver ? <Zap className="w-10 h-10 animate-pulse" /> : <Upload className="w-10 h-10" />}
                </div>
                <h2 className="font-display font-black text-2xl italic mb-3 luxury-text">SECURE VAULT INGESTION.</h2>
                <p className="text-muted-foreground font-medium text-sm mb-6 max-w-xs mx-auto">Drop payload here. Files are scanned for threats & illegal content before sharing.</p>
                <div className="flex items-center justify-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Threat + Illegal Content Scanning Active</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File info */}
              <div className="glass-dark p-6 rounded-[2rem] border border-white/10 shadow-xl relative overflow-hidden group">
                <div className="flex items-center gap-5 relative z-10">
                  <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <File className="w-8 h-8 text-primary/40" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-display font-black text-lg italic truncate luxury-text">{selectedFile.name}</h4>
                    <p className="text-xs font-bold text-muted-foreground">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <button onClick={reset} className="p-3 rounded-xl bg-secondary hover:bg-destructive/10 hover:text-destructive transition-all">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className={`mt-5 p-4 rounded-2xl border flex items-center gap-4 transition-all ${
                  scanStatus === 'scanning' ? 'bg-secondary/50 border-white/5 animate-pulse' :
                  scanStatus === 'safe' ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-500' :
                  scanStatus === 'illegal' ? 'bg-red-900/20 border-red-500/40 text-red-400' :
                  'bg-destructive/5 border-destructive/20 text-destructive'
                }`}>
                  {scanStatus === 'scanning' ? <Activity className="w-5 h-5 animate-spin" /> :
                   scanStatus === 'safe' ? <ShieldCheck className="w-5 h-5" /> :
                   scanStatus === 'illegal' ? <AlertOctagon className="w-5 h-5 animate-pulse" /> :
                   <ShieldAlert className="w-5 h-5" />}
                  <span className="text-[10px] font-black uppercase tracking-widest">{scanMessage}</span>
                </div>

                {/* Illegal content hard-block */}
                {scanStatus === 'illegal' && (
                  <div className="mt-4 p-4 rounded-2xl bg-red-950/40 border border-red-500/30">
                    <div className="flex items-center gap-3 mb-2">
                      <Ban className="w-5 h-5 text-red-500" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-red-400">SECURITY VIOLATION — SHARING PERMANENTLY BLOCKED</span>
                    </div>
                    <p className="text-[9px] text-red-500/60 font-mono uppercase tracking-wider">This file has been flagged for containing illegal content markers. Incident has been logged.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ——— LINK TAB ——— */}
      {activeTab === 'link' && (
        <div className="space-y-4">
          <div className="glass-dark p-8 rounded-[2rem] border border-white/10 shadow-xl space-y-5">
            <div>
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-3 flex items-center gap-2">
                <Link2 className="w-3.5 h-3.5" /> URL to Share
              </label>
              <div className="flex gap-3">
                <input
                  type="url"
                  value={linkInput}
                  onChange={(e) => { setLinkInput(e.target.value); setLinkScanStatus('idle'); setLinkScanMessage(''); }}
                  placeholder="https://example.com/document"
                  className="flex-1 bg-secondary/50 border border-white/5 rounded-xl py-4 px-5 text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <button
                  onClick={scanLink}
                  disabled={!linkInput.trim() || linkScanStatus === 'scanning'}
                  className="px-6 rounded-xl bg-primary text-primary-foreground font-black text-[10px] uppercase tracking-widest hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/20"
                >
                  {linkScanStatus === 'scanning' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'SCAN'}
                </button>
              </div>
            </div>

            {linkScanStatus !== 'idle' && (
              <div className={`p-4 rounded-2xl border flex items-center gap-4 transition-all ${
                linkScanStatus === 'scanning' ? 'bg-secondary/50 border-white/5 animate-pulse' :
                linkScanStatus === 'safe' ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-500' :
                linkScanStatus === 'illegal' ? 'bg-red-900/20 border-red-500/40 text-red-400' :
                'bg-destructive/5 border-destructive/20 text-destructive'
              }`}>
                {linkScanStatus === 'scanning' ? <Activity className="w-5 h-5 animate-spin" /> :
                 linkScanStatus === 'safe' ? <ShieldCheck className="w-5 h-5" /> :
                 linkScanStatus === 'illegal' ? <AlertOctagon className="w-5 h-5 animate-pulse" /> :
                 <ShieldAlert className="w-5 h-5" />}
                <span className="text-[10px] font-black uppercase tracking-widest">{linkScanMessage}</span>
              </div>
            )}

            {linkScanStatus === 'illegal' && (
              <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/30">
                <div className="flex items-center gap-3 mb-2">
                  <Ban className="w-5 h-5 text-red-500" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-red-400">ILLEGAL LINK — CANNOT BE SHARED</span>
                </div>
                <p className="text-[9px] text-red-500/60 font-mono uppercase tracking-wider">This URL has been identified as pointing to illegal or malicious content. Sharing is permanently blocked.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ——— SECURITY PROTOCOLS (shared settings) ——— */}
      {currentSafe && (
        <div className="glass-dark p-10 rounded-[3rem] border border-white/10 shadow-2xl space-y-10 animate-reveal-up">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-black text-xl italic luxury-text">SECURITY PROTOCOLS.</h3>
            <Fingerprint className="w-6 h-6 text-primary/50" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="space-y-6">
              <div>
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-4 flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" /> Expiry Threshold
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {EXPIRY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setExpiry(opt.value)}
                      className={`py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                        expiry === opt.value ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/20' : 'bg-secondary/50 text-muted-foreground hover:bg-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-4 flex items-center gap-2">
                  <Hash className="w-3.5 h-3.5" /> Max Retrievals
                </label>
                <input
                  type="number"
                  value={maxDownloads}
                  onChange={(e) => setMaxDownloads(e.target.value)}
                  placeholder="UNLIMITED"
                  className="w-full bg-secondary/50 border border-white/5 rounded-xl py-4 px-5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-4 flex items-center gap-2">
                <Shield className="w-3.5 h-3.5" /> Access Rights
              </label>
              {[
                { id: 'consent', label: 'Manual Approval Required', desc: 'Receiver must wait for your permission', checked: requiresApproval, set: setRequiresApproval, warning: true },
                { id: 'view', label: 'Permit In-Browser Viewing', desc: 'Allow preview without download', checked: allowViewing, set: setAllowViewing, warning: false },
                { id: 'down', label: 'Permit Download', desc: 'Allow saving the file locally', checked: allowDownloading, set: setAllowDownloading, warning: false },
                { id: 'edit', label: 'Permit Editing', desc: 'Allow receiver to edit and re-upload', checked: allowEditing, set: setAllowEditing, warning: false },
              ].map(opt => (
                <label key={opt.id} className={`flex items-center gap-4 p-4 rounded-2xl border cursor-pointer transition-all group ${
                  opt.warning && opt.checked ? 'bg-orange-500/10 border-orange-500/20' : 'bg-secondary/30 border-white/5 hover:bg-secondary/50'
                }`}>
                  <input type="checkbox" checked={opt.checked} onChange={(e) => opt.set(e.target.checked)} className="hidden" />
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all shrink-0 ${
                    opt.checked ? (opt.warning ? 'bg-orange-500 border-orange-500' : 'bg-primary border-primary') : 'border-white/10 group-hover:border-primary/50'
                  }`}>
                    {opt.checked && <CheckCircle className="w-4 h-4 text-white" />}
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-foreground/80">{opt.label}</span>
                    <p className="text-[8px] text-muted-foreground mt-0.5">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="pt-6 border-t border-white/5">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-4 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5" /> Encryption Cipher (Required)
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className={`w-full bg-secondary/50 border rounded-2xl py-5 px-6 text-sm font-mono text-foreground focus:outline-none transition-all ${
                  !password.trim() ? 'border-destructive/30' : 'border-white/5 focus:border-primary/50'
                }`}
              />
              {!password.trim() && (
                <div className="absolute right-5 top-1/2 -translate-y-1/2 flex items-center gap-2 text-destructive animate-pulse">
                  <AlertTriangle className="w-4 h-4" />
                  <span className="text-[8px] font-black uppercase tracking-widest italic">Cipher Missing</span>
                </div>
              )}
            </div>
          </div>

          {uploading ? (
            <div className="space-y-4">
              <div className="h-2 w-full bg-secondary/50 rounded-full overflow-hidden">
                <div className="h-full bg-primary transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
              </div>
              <div className="flex justify-between items-center text-[8px] font-black uppercase tracking-widest text-muted-foreground animate-pulse">
                <span>{uploadProgress < 50 ? 'Initializing AES-256' : uploadProgress < 85 ? 'Transmitting Segment' : 'Finalizing Hash'}</span>
                <span>{uploadProgress}%</span>
              </div>
            </div>
          ) : (
            <button
              onClick={activeTab === 'file' ? handleUpload : handleLinkShare}
              disabled={!password.trim() || (!selectedFile && activeTab === 'file') || (activeTab === 'link' && !linkInput.trim())}
              className={`w-full py-5 rounded-2xl font-black text-xs uppercase tracking-[0.3em] transition-all relative overflow-hidden group ${
                (!password.trim()) ? 'bg-muted text-muted-foreground opacity-50 cursor-not-allowed' : 'bg-primary text-primary-foreground shadow-2xl shadow-primary/30 hover:scale-[1.02] active:scale-95'
              }`}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
              <span className="relative z-10 flex items-center justify-center gap-3">
                <Zap className="w-5 h-5" />
                {activeTab === 'file' ? 'Commit & Deploy File Bridge' : 'Secure & Deploy Link Bridge'}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
