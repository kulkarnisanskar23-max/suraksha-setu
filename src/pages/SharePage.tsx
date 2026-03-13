import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Shield, Lock, Download, Clock, AlertTriangle, CheckCircle, Eye, EyeOff, File } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { decryptFile, hashPassword } from '@/lib/encryption';
import { useLocale } from '@/context/LocaleContext';
import { getRecipientPermissions, getEditedFile, saveEditedFile } from '@/lib/localPermissions';
import { toast } from 'sonner';

interface ShareLinkData {
  id: string;
  token: string;
  expires_at: string | null;
  max_downloads: number | null;
  download_count: number;
  is_active: boolean;
  password_hash: string | null;
  encrypted_files: {
    id: string;
    original_name: string;
    file_type: string;
    file_size: number;
    storage_path: string;
    iv: string;
    encrypted_key: string;
  };
}

export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const [linkData, setLinkData] = useState<ShareLinkData | null>(null);
  const [status, setStatus] = useState<'loading' | 'expired' | 'pending' | 'needs-password' | 'ready' | 'downloading' | 'error'>('loading');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [downloadComplete, setDownloadComplete] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [canEdit, setCanEdit] = useState(false);
  const [permissions, setPermissions] = useState({ canView: true, canDownload: true, canEdit: false });
  const [localEditedVersion, setLocalEditedVersion] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const { t } = useLocale();

  useEffect(() => {
    if (token) fetchLink();
  }, [token]);

  const fetchLink = async () => {
    const { data, error } = await supabase
      .from('share_links')
      .select(`
        id, token, expires_at, max_downloads, download_count, is_active, password_hash,
        encrypted_files (id, original_name, file_type, file_size, storage_path, iv, encrypted_key)
      `)
      .eq('token', token)
      .single();

    if (error || !data) {
      setStatus('expired');
      setErrorMessage(t('fileExpired'));
      return;
    }

    const link = data as unknown as ShareLinkData;

    // Check pending approval
    if (!link.is_active) {
      setStatus('pending');
      setErrorMessage(t('appRequiresApproval'));
      return;
    }

    // Check expiry
    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      setStatus('expired');
      setErrorMessage(t('fileExpired'));
      return;
    }
    if (link.max_downloads !== null && link.download_count >= link.max_downloads) {
      setStatus('expired');
      setErrorMessage(t('maxDownloadReached'));
      return;
    }

    setLinkData(link);
    const perms = getRecipientPermissions(link.encrypted_files.id);
    setPermissions(perms);
    setCanEdit(perms.canEdit);
    setLocalEditedVersion(!!getEditedFile(link.encrypted_files.id));

    if (link.password_hash) {
      setStatus('needs-password');
    } else {
      setStatus('ready');
    }
  };

  const verifyPassword = async () => {
    if (!linkData || !password.trim()) {
      setPasswordError('Please enter the password.');
      return;
    }
    const hash = await hashPassword(password);
    if (hash === linkData.password_hash) {
      setPasswordError('');
      setStatus('ready');
    } else {
      setPasswordError('Incorrect password. Please try again.');
    }
  };

  const processFileAction = async (action: 'download' | 'view') => {
    if (!linkData) return;
    setStatus('downloading');

    let newWindow: Window | null = null;
    if (action === 'view') {
      newWindow = window.open('', '_blank');
      if (newWindow) {
        newWindow.document.write('<html><head><title>Loading file...</title></head><body style="background:#1a1a1a;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;"><h2>Decrypting and loading file...</h2></body></html>');
      }
    }

    try {
      const file = linkData.encrypted_files;
      const edited = getEditedFile(file.id);

      let blob: Blob;
      let downloadName = '';
      
      if (edited) {
        const res = await fetch(edited.dataUrl);
        blob = await res.blob();
        downloadName = `[Edited]_${edited.fileName || file.original_name}`;
      } else {
        // Download encrypted file from storage
        const { data: blobData, error: dlError } = await supabase.storage
          .from('encrypted-files')
          .download(file.storage_path);

        if (dlError || !blobData) throw new Error('Failed to download file.');

        // Decrypt
        const encryptedBuffer = await blobData.arrayBuffer();
        const decryptedBuffer = await decryptFile(encryptedBuffer, file.encrypted_key, file.iv);
        
        blob = new Blob([decryptedBuffer], { type: file.file_type || 'application/octet-stream' });
        downloadName = file.original_name;
      }

      // Log download & increment count
      await supabase.from('download_logs').insert({ share_link_id: linkData.id });
      await supabase
        .from('share_links')
        .update({ download_count: linkData.download_count + 1 })
        .eq('id', linkData.id);

      const url = URL.createObjectURL(blob);

      if (action === 'download') {
        const a = document.createElement('a');
        a.href = url;
        a.download = downloadName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (action === 'view' && newWindow) {
        newWindow.location.href = url;
      }

      setDownloadComplete(true);
      setStatus('ready');
    } catch (err) {
      console.error(err);
      if (newWindow) newWindow.close();
      setStatus('error');
      setErrorMessage(t('decryptionFailed'));
    }
  };

  const handleDownload = () => processFileAction('download');
  const handleView = () => processFileAction('view');

  const handleEditUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !linkData) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      saveEditedFile(
        linkData.encrypted_files.id,
        dataUrl,
        file.name,
        file.size,
        file.type
      );
      toast.success('File edited successfully! New version saved locally.');
      setLocalEditedVersion(true);
    };
    reader.readAsDataURL(file);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="min-h-screen bg-background grid-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <a href="/" className="inline-flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center glow animate-cyber-pulse">
              <Shield className="w-6 h-6 text-cyber" />
            </div>
            <div className="text-left">
              <div className="font-display font-bold text-lg text-gradient-cyber">SURKSHA SETU</div>
              <div className="text-xs font-mono-cyber text-muted-foreground tracking-widest">SECURE FILE BRIDGE</div>
            </div>
          </a>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-border bg-card/80 glass p-6 cyber-clip">

          {/* Loading */}
          {status === 'loading' && (
            <div className="text-center py-8">
              <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" />
              <p className="text-muted-foreground font-mono-cyber text-sm">{t('verifyingLink')}</p>
            </div>
          )}

          {/* Pending approval */}
          {status === 'pending' && (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center mx-auto mb-4">
                <Clock className="w-8 h-8 text-amber-700" />
              </div>
              <h2 className="font-display font-bold text-xl text-foreground mb-2">{t('waitingApproval')}</h2>
              <p className="text-amber-700 text-sm bg-amber-50 border border-amber-100 rounded-lg p-3 font-mono-cyber">
                {errorMessage || t('appRequiresApproval')}
              </p>
              <a href="/" className="inline-block mt-4 text-xs text-muted-foreground hover:text-foreground transition-colors">
                {t('goToApp')}
              </a>
            </div>
          )}

          {/* Expired */}
          {(status === 'expired' || status === 'error') && (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-destructive" />
              </div>
              <h2 className="font-display font-bold text-xl text-foreground mb-2">{t('accessDenied')}</h2>
              <p className="text-destructive text-sm bg-destructive/10 border border-destructive/20 rounded-lg p-3 font-mono-cyber">
                {errorMessage || t('fileExpired')}
              </p>
              <a href="/" className="inline-block mt-4 text-xs text-muted-foreground hover:text-foreground transition-colors">
                {t('goToApp')}
              </a>
            </div>
          )}

          {/* Password */}
          {status === 'needs-password' && (
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center">
                  <Lock className="w-5 h-5 text-accent-glow" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg text-foreground">{t('passwordRequired')}</h2>
                  <p className="text-xs text-muted-foreground">{t('passwordProtected')}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && verifyPassword()}
                    placeholder={t('enterPassword')}
                    className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordError && (
                  <p className="text-xs text-destructive flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> {passwordError}
                  </p>
                )}
                <button
                  onClick={verifyPassword}
                  className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-display font-semibold tracking-wide hover:bg-primary/90 transition-all glow"
                >
                  {t('unlockFile')}
                </button>
              </div>
            </div>
          )}

          {/* Ready / Downloading */}
          {(status === 'ready' || status === 'downloading') && linkData && (
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                  downloadComplete ? 'bg-primary/10 border border-primary/20' : 'bg-secondary border border-border'
                }`}>
                  {downloadComplete
                    ? <CheckCircle className="w-5 h-5 text-cyber" />
                    : <Download className="w-5 h-5 text-muted-foreground" />
                  }
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg text-foreground">
                    {downloadComplete ? t('downloadComplete') : t('secureDownload')}
                  </h2>
                  <p className="text-xs text-muted-foreground">{t('decryptLocalNote')}</p>
                </div>
              </div>

              {/* File info */}
              <div className="p-4 rounded-xl bg-secondary border border-border mb-4 space-y-2">
                <div className="flex items-center justify-between">
                <span className="text-xs font-mono-cyber text-muted-foreground uppercase tracking-widest">{t('fileLabel')}</span>
                  <span className="text-sm text-foreground font-medium truncate max-w-48">{linkData.encrypted_files.original_name}</span>
                </div>
                <div className="flex items-center justify-between">
                <span className="text-xs font-mono-cyber text-muted-foreground uppercase tracking-widest">{t('sizeLabel')}</span>
                  <span className="text-sm text-foreground">
                    {localEditedVersion && linkData ? formatFileSize(getEditedFile(linkData.encrypted_files.id)?.fileSize || 0) : formatFileSize(linkData.encrypted_files.file_size)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                <span className="text-xs font-mono-cyber text-muted-foreground uppercase tracking-widest">{t('downloadsLabel')}</span>
                  <span className="text-sm text-foreground">
                    {linkData.download_count}
                    {linkData.max_downloads && ` / ${linkData.max_downloads}`}
                  </span>
                </div>
                {linkData.expires_at && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono-cyber text-muted-foreground uppercase tracking-widest">{t('expiresLabel')}</span>
                    <span className="text-sm text-foreground flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-accent-glow" />
                      {new Date(linkData.expires_at).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 mt-4">
                {permissions.canView && (
                  <button
                    onClick={handleView}
                    disabled={status === 'downloading'}
                    className="w-full py-3 rounded-lg bg-secondary text-foreground font-display font-semibold tracking-wide border border-border hover:bg-secondary/80 transition-all disabled:opacity-70"
                  >
                    {status === 'downloading' ? 'Processing...' : 'View Option'}
                  </button>
                )}

                <div className="flex gap-2">
                  {permissions.canDownload && (
                    <button
                      onClick={handleDownload}
                      disabled={status === 'downloading'}
                      className="flex-1 py-3 rounded-lg bg-primary text-primary-foreground font-display font-semibold tracking-wide hover:bg-primary/90 transition-all glow disabled:opacity-70"
                    >
                      {status === 'downloading' ? 'Processing...' : (localEditedVersion ? 'Download Edited Option' : 'Download Option')}
                    </button>
                  )}
                  
                  {permissions.canEdit && (
                    <>
                      <input 
                        type="file" 
                        className="hidden" 
                        ref={editInputRef} 
                        onChange={handleEditUpload} 
                      />
                      <button
                        onClick={() => editInputRef.current?.click()}
                        disabled={status === 'downloading'}
                        className="flex-1 py-3 rounded-lg bg-accent/20 text-accent font-display font-semibold border border-accent/20 hover:bg-accent/30 transition-all"
                      >
                        Edit Option
                      </button>
                    </>
                  )}
                </div>

                {!permissions.canView && !permissions.canDownload && !permissions.canEdit && (
                  <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-center text-xs">
                    No permissions granted for this file.
                  </div>
                )}
              </div>

              <p className="text-center text-xs text-muted-foreground mt-3 font-mono-cyber">
                {t('decryptLocalNote')}
              </p>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-4 font-mono-cyber">
          Powered by <a href="/" className="text-cyber hover:underline">SURKSHA SETU</a> · Share files safely. Prevent leaks.
        </p>
      </div>
    </div>
  );
}
