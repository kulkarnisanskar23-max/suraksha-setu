import { useState, useEffect } from 'react';
import { FileText, Image as ImageIcon, FileCode, ExternalLink, Download } from 'lucide-react';

interface FilePreviewProps {
  blob: Blob;
  fileType: string;
  fileName: string;
}

export default function FilePreview({ blob, fileType, fileName }: FilePreviewProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);

    if (fileType.startsWith('text/') || fileType === 'application/json' || fileType === 'application/javascript') {
      const reader = new FileReader();
      reader.onload = (e) => {
        setTextContent(e.target?.result as string);
      };
      reader.readAsText(blob);
    }

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [blob, fileType]);

  const isImage = fileType.startsWith('image/');
  const isPDF = fileType === 'application/pdf';
  const isText = textContent !== null;

  if (isImage && previewUrl) {
    return (
      <div className="flex flex-col items-center">
        <img 
          src={previewUrl} 
          alt={fileName} 
          className="max-w-full max-h-[60vh] rounded-lg border border-white/10 shadow-2xl" 
        />
      </div>
    );
  }

  if (isPDF && previewUrl) {
    return (
      <iframe
        src={previewUrl}
        className="w-full h-[70vh] rounded-lg border border-white/10"
        title={fileName}
      />
    );
  }

  if (isText) {
    return (
      <div className="w-full h-[70vh] bg-black/40 border border-white/10 rounded-lg p-6 overflow-auto font-mono text-xs text-emerald-400">
        <pre>{textContent}</pre>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-64 text-center">
      <div className="w-20 h-20 rounded-3xl bg-secondary flex items-center justify-center mb-6">
        <FileText className="w-10 h-10 text-primary/40" />
      </div>
      <h3 className="font-display font-bold text-lg mb-2 italic">PREVIEW UNAVAILABLE.</h3>
      <p className="text-muted-foreground text-xs font-medium max-w-xs">The protocol does not support live insights for <span className="text-primary">{fileType}</span> payloads. Please retrieve the payload for full analysis.</p>
    </div>
  );
}
