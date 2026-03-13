import { useState, useRef, useCallback } from 'react';
import { Upload, File, AlertTriangle, CheckCircle, Loader2, X, Shield, Clock, Hash, Lock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { encryptFile } from '@/lib/encryption';
import { scanFile } from '@/lib/fileScanner';
import { scanImageForNudity } from '@/lib/nsfwScanner';
import { hashPassword } from '@/lib/encryption';
import { playSiren } from '@/lib/audioEffects';
import { setRecipientPermissions } from '@/lib/localPermissions';

type ExpiryOption = '10min' | '1hour' | '24hours' | 'never';

const EXPIRY_OPTIONS: { value: ExpiryOption; label: string }[] = [
  { value: '10min', label: '10 Minutes' },
  { value: '1hour', label: '1 Hour' },
  { value: '24hours', label: '24 Hours' },
  { value: 'never', label: 'Never' },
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
}

interface FileUploaderProps {
  onUploadComplete?: () => void;
}

export default function FileUploader({ onUploadComplete }: FileUploaderProps) {
  const { user } = useAuth();
  const { t } = useLocale();
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [expiry, setExpiry] = useState<ExpiryOption>('24hours');
  const [maxDownloads, setMaxDownloads] = useState<string>('');
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'safe' | 'blocked'>('idle');
  const [scanMessage, setScanMessage] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [uploadError, setUploadError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [allowEditing, setAllowEditing] = useState(false);
  const [allowViewing, setAllowViewing] = useState(true);
  const [allowDownloading, setAllowDownloading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    setSelectedFile(file);
    setScanStatus('scanning');
    setScanMessage(t('scanningThreats'));
    setResult(null);
    setUploadError(false);

    const scanResult = await scanFile(file);
    if (!scanResult.safe) {
      setScanStatus('blocked');
      setScanMessage(scanResult.reason || t('uploadBlockedUnsafe'));
      playSiren();
      
      // Log security threat
      if (user) {
        await supabase.from('security_logs').insert({
          user_id: user.id,
          file_name: file.name,
          threat_count: scanResult.threatCount,
          threat_details: scanResult.threats
        });
        onUploadComplete?.();
      }
      return;
    }

    // Additional content moderation for images (nudity/adult content)
    const nudityResult = await scanImageForNudity(file);
    if (!nudityResult.safe) {
      setScanStatus('blocked');
      setScanMessage(nudityResult.reason || t('uploadBlockedUnsafe'));
      playSiren();

      // Log security threat (nudity/content violation)
      if (user) {
        await supabase.from('security_logs').insert({
          user_id: user.id,
          file_name: file.name,
          threat_count: 1,
          threat_details: [nudityResult.reason || 'Adult content detected']
        });
        onUploadComplete?.();
      }
      return;
    }

    setScanStatus('safe');
    setScanMessage(t('scanPassed'));
  }, [t, user]);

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

  const handleUpload = async () => {
    if (!selectedFile || !user || scanStatus !== 'safe' || !password.trim()) return;

    setUploading(true);
    setUploadProgress(10);

    try {
      // Encrypt file client-side
      setUploadProgress(20);
      const { encryptedData, iv, keyStr } = await encryptFile(selectedFile);
      setUploadProgress(50);

      // Upload encrypted blob
      const encryptedFileName = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.enc`;
      const encryptedBlob = new Blob([encryptedData], { type: 'application/octet-stream' });

      const { error: uploadError } = await supabase.storage
        .from('encrypted-files')
        .upload(encryptedFileName, encryptedBlob);

      if (uploadError) throw uploadError;
      setUploadProgress(70);

      // Save file metadata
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
          encrypted_key: keyStr,
        })
        .select()
        .single();

      if (dbError) throw dbError;
      setUploadProgress(85);

      // Create share link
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

      if (shareError) throw shareError;
      
      // Save the recipient permissions to localStorage
      setRecipientPermissions(fileRecord.id, {
        canView: allowViewing,
        canDownload: allowDownloading,
        canEdit: allowEditing
      });

      setUploadProgress(100);

      const shareUrl = `${window.location.origin}/share/${shareLink.token}`;
      setResult({ shareUrl, token: shareLink.token });
      onUploadComplete?.();
    } catch (err) {
      console.error('Upload failed:', err);
      setUploadError(true);
      setScanMessage(t('uploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const copyLink = () => {
    if (result) {
      navigator.clipboard.writeText(result.shareUrl);
      setCopied(true);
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
    setRequiresApproval(false);
    setAllowEditing(false);
    setAllowViewing(true);
    setAllowDownloading(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Result */}
      {result ? (
        <div className="p-6 rounded-xl border border-primary/30 bg-primary/5 space-y-4">
          <div className="flex items-center gap-2 text-cyber">
            <CheckCircle className="w-5 h-5" />
            <span className="font-display font-semibold text-lg">{t('fileUploaded')}</span>
          </div>
          <p className="text-sm text-muted-foreground">{t('shareThisLink')}</p>
          <div className="flex gap-2">
            <input
              readOnly
              value={result.shareUrl}
              className="flex-1 px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground font-mono-cyber truncate"
            />
            <button
              onClick={copyLink}
              className={`px-4 py-2 rounded-lg font-display font-semibold text-sm transition-all ${
                copied
                  ? 'bg-primary/20 text-cyber border border-primary/30'
                  : 'bg-primary text-primary-foreground glow hover:bg-primary/90'
              }`}
            >
              {copied ? t('copied') : t('copy')}
            </button>
          </div>
          <button onClick={reset} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            {t('uploadAnother')}
          </button>
        </div>
      ) : (
        <>
          {/* Drop zone */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileSelect}
            className="hidden"
            accept="*"
          />
          {!selectedFile ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${
                dragOver
                  ? 'border-primary bg-primary/10 glow'
                  : 'border-border hover:border-primary/50 hover:bg-primary/5'
              }`}
            >
              <Upload className={`w-12 h-12 mx-auto mb-3 ${dragOver ? 'text-cyber' : 'text-muted-foreground'}`} />
              <p className="font-display font-semibold text-foreground mb-1">{t('dropFile')}</p>
              <p className="text-xs text-muted-foreground font-mono-cyber">{t('dropTip')}</p>
              <div className="absolute top-3 right-3 flex items-center gap-1 text-xs text-cyber font-mono-cyber">
                <Shield className="w-3 h-3" />
                <span>{t('scanned')}</span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-border bg-card space-y-3">
              {/* File info */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center">
                  <File className="w-5 h-5 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate text-sm">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                </div>
                <button onClick={reset} className="text-muted-foreground hover:text-foreground">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scan status */}
              <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
                scanStatus === 'scanning' ? 'bg-secondary text-muted-foreground' :
                scanStatus === 'safe' ? 'bg-primary/10 border border-primary/20 text-cyber' :
                scanStatus === 'blocked' ? 'bg-destructive/10 border border-destructive/30 text-destructive' : ''
              }`}>
                {uploadError && (
                  <div className="flex flex-col gap-1 text-destructive">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      <span className="font-bold uppercase tracking-wider">Upload Failed (Technical Error)</span>
                    </div>
                    <span className="text-xs opacity-90">{scanMessage}. Please check your connection or storage settings.</span>
                  </div>
                )}
                {scanStatus === 'blocked' && (
                  <div className="flex flex-col gap-1 text-destructive">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      <span className="font-bold uppercase tracking-wider">Security Blocked (Illegal Content)</span>
                    </div>
                    <span className="text-xs opacity-90">{scanMessage}</span>
                  </div>
                )}
                {scanStatus === 'scanning' && <Loader2 className="w-4 h-4 animate-spin" />}
                {scanStatus === 'safe' && !uploadError && <CheckCircle className="w-4 h-4" />}
                {!uploadError && scanStatus !== 'blocked' && <span>{scanMessage}</span>}
              </div>
            </div>
          )}

          {/* Options */}
          {selectedFile && scanStatus === 'safe' && (
            <div className="space-y-3 p-4 rounded-xl border border-border bg-card">
              <h3 className="font-display font-semibold text-foreground text-sm uppercase tracking-widest">{t('shareSettings')}</h3>

              {/* Expiry */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-mono-cyber text-muted-foreground mb-2 uppercase tracking-widest">
                    <Clock className="w-3 h-3" /> {t('expiryTime')}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {EXPIRY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setExpiry(opt.value)}
                      className={`px-2 py-1.5 rounded-lg text-xs font-display font-semibold transition-all ${
                        expiry === opt.value
                          ? 'bg-primary text-primary-foreground glow'
                          : 'bg-secondary text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Max downloads */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-mono-cyber text-muted-foreground mb-2 uppercase tracking-widest">
                    <Hash className="w-3 h-3" /> {t('maxDownloadsOptional')}
                </label>
                <input
                  type="number"
                  value={maxDownloads}
                  onChange={(e) => setMaxDownloads(e.target.value)}
                  placeholder="Unlimited"
                  min="1"
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary text-sm"
                />
              </div>

              {/* Consent requirement */}
              <div className="flex items-start gap-2 mb-3">
                <input
                  id="consent"
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-border bg-secondary text-primary focus:ring-primary"
                />
                <label htmlFor="consent" className="text-xs font-mono-cyber text-muted-foreground">
                  Require recipient approval before the file can be downloaded.
                </label>
              </div>

              {/* Allow Editing */}
              <div className="flex items-start gap-2">
                <input
                  id="allowEditing"
                  type="checkbox"
                  checked={allowEditing}
                  onChange={(e) => setAllowEditing(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-border bg-secondary text-primary focus:ring-primary"
                />
                <label htmlFor="allowEditing" className="text-xs font-mono-cyber text-muted-foreground">
                  Allow receivers to edit and update this file.
                </label>
              </div>

              {/* Allow Viewing */}
              <div className="flex items-start gap-2">
                <input
                  id="allowViewing"
                  type="checkbox"
                  checked={allowViewing}
                  onChange={(e) => setAllowViewing(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-border bg-secondary text-primary focus:ring-primary"
                />
                <label htmlFor="allowViewing" className="text-xs font-mono-cyber text-muted-foreground">
                  Allow receivers to view the file in browser.
                </label>
              </div>

              {/* Allow Downloading */}
              <div className="flex items-start gap-2">
                <input
                  id="allowDownloading"
                  type="checkbox"
                  checked={allowDownloading}
                  onChange={(e) => setAllowDownloading(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-border bg-secondary text-primary focus:ring-primary"
                />
                <label htmlFor="allowDownloading" className="text-xs font-mono-cyber text-muted-foreground">
                  Allow receivers to download the file.
                </label>
              </div>

              {/* Password */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-mono-cyber text-muted-foreground mb-2 uppercase tracking-widest">
                    <Lock className="w-3 h-3" /> {t('passwordProtection')}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter a strong password (REQUIRED)"
                  required
                  className={`w-full px-3 py-2 rounded-lg bg-secondary border text-foreground placeholder-muted-foreground focus:outline-none text-sm transition-all ${
                    !password.trim() ? 'border-destructive/50 ring-1 ring-destructive/20' : 'border-border focus:border-primary'
                  }`}
                />
                {!password.trim() && (
                  <p className="text-[10px] text-destructive mt-1 font-mono-cyber uppercase tracking-tighter italic">
                    Password is required to secure your file
                  </p>
                )}
              </div>

              {/* Upload button */}
              {uploading ? (
                <div className="space-y-2">
                  <div className="w-full bg-secondary rounded-full h-2 overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-300 rounded-full glow"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-center text-muted-foreground font-mono-cyber">
                    {uploadProgress < 50 ? t('encrypting') : uploadProgress < 80 ? t('uploading') : t('finalizing')}
                  </p>
                </div>
              ) : (
                <button
                  onClick={handleUpload}
                  disabled={!password.trim()}
                  className={`w-full py-3 rounded-lg font-display font-semibold tracking-wide transition-all glow ${
                    !password.trim() 
                      ? 'bg-muted text-muted-foreground cursor-not-allowed opacity-50 grayscale' 
                      : 'bg-primary text-primary-foreground hover:bg-primary/90'
                  }`}
                >
                  {t('encryptAndUpload')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
