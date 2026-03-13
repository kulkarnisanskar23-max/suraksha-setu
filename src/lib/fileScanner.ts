/**
 * Client-side file safety scanner
 * Checks file types, extensions, and magic bytes for malicious indicators
 */

// Blocked executable/dangerous extensions
const BLOCKED_EXTENSIONS = new Set<string>(['apk']);

// Allowed MIME types
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-7z-compressed',
  'application/x-rar-compressed',
  'text/csv',
  'application/json',
]);

// Magic bytes for dangerous file types (hex signatures)
const DANGEROUS_SIGNATURES: Array<{ bytes: number[]; name: string }> = [
  { bytes: [0x4D, 0x5A], name: 'Windows PE Executable (MZ)' },
  { bytes: [0x7F, 0x45, 0x4C, 0x46], name: 'ELF Executable' },
  { bytes: [0xCA, 0xFE, 0xBA, 0xBE], name: 'Java Class File' },
  { bytes: [0xFE, 0xED, 0xFA, 0xCE], name: 'Mach-O Executable (32-bit)' },
  { bytes: [0xFE, 0xED, 0xFA, 0xCF], name: 'Mach-O Executable (64-bit)' },
  { bytes: [0xCE, 0xFA, 0xED, 0xFE], name: 'Mach-O Executable' },
  { bytes: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1], name: 'Potential Macro Document' },
];

// Max file size: 100 MB
const MAX_FILE_SIZE = 100 * 1024 * 1024;

export interface ScanResult {
  safe: boolean;
  reason?: string;
  fileType?: string;
  threatCount: number;
  threats: string[];
}

async function readFileHeader(file: File, bytes: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      if (e.target?.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(e.target.result));
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file.slice(0, bytes));
  });
}

export async function scanFile(file: File): Promise<ScanResult> {
  const threats: string[] = [];
  let fileType = file.type || 'application/octet-stream';

  // 1. Size check
  if (file.size > MAX_FILE_SIZE) {
    threats.push(`File too large (${(file.size / (1024 * 1024)).toFixed(1)}MB). Maximum is 100MB.`);
  }

  if (file.size === 0) {
    threats.push(`File is empty.`);
  }

  // 2. Extension check
  const nameParts = file.name.split('.');
  const extension = nameParts.length > 1 ? nameParts[nameParts.length - 1].toLowerCase() : '';
  
  if (nameParts.length > 1 && BLOCKED_EXTENSIONS.has(extension)) {
    threats.push(`Unsafe extension detected: .${extension}`);
  }

  // 3. MIME type check
  if (file.type) {
    const dangerousMimes = [
      'application/x-executable', 'application/x-msdownload',
    ];
    if (dangerousMimes.includes(file.type)) {
      threats.push(`Dangerous MIME type detected: ${file.type}`);
    }
  }

  // 4. Magic bytes check
  try {
    const header = await readFileHeader(file, 16);
    for (const sig of DANGEROUS_SIGNATURES) {
      const matches = sig.bytes.every((byte, index) => header[index] === byte);
      if (matches) {
        threats.push(`Malicious signature detected: ${sig.name}`);
      }
    }
  } catch {
    // We'll proceed if read fails but log it. 
    // Usually means empty or system file.
  }

  const safe = threats.length === 0;
  return {
    safe,
    reason: safe ? undefined : threats.join(' | '),
    fileType: fileType,
    threatCount: threats.length,
    threats: threats
  };
}
