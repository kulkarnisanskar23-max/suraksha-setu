/**
 * Client-side file & link safety scanner
 * Checks file types, extensions, magic bytes, illegal patterns, and URLs
 */

// ——— File Extension Blacklist ———
const BLOCKED_EXTENSIONS = new Set<string>(['apk', 'bat', 'cmd', 'com', 'exe', 'js', 'msi', 'ps1', 'scr', 'vbs']);

// ——— Dangerous MIME types ———
const DANGEROUS_MIMES = new Set([
  'application/x-executable',
  'application/x-msdownload',
  'application/x-sh',
  'application/x-bat',
]);

// ——— Magic bytes (hex signatures) for executables ———
const DANGEROUS_SIGNATURES: Array<{ bytes: number[]; name: string }> = [
  { bytes: [0x4D, 0x5A], name: 'Windows PE Executable (MZ)' },
  { bytes: [0x7F, 0x45, 0x4C, 0x46], name: 'ELF Executable' },
  { bytes: [0xCA, 0xFE, 0xBA, 0xBE], name: 'Java Class File' },
  { bytes: [0xFE, 0xED, 0xFA, 0xCE], name: 'Mach-O Executable (32-bit)' },
  { bytes: [0xFE, 0xED, 0xFA, 0xCF], name: 'Mach-O Executable (64-bit)' },
  { bytes: [0xCE, 0xFA, 0xED, 0xFE], name: 'Mach-O Executable' },
  { bytes: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1], name: 'Potential Macro Document' },
];

/**
 * Keyword patterns that flag a file as potentially illegal content.
 * These are checked against the file name.
 */
const ILLEGAL_FILENAME_PATTERNS: RegExp[] = [
  /stolen.?data/i,
  /malware.?source/i,
  /exploit.?kit/i,
  /child.?porn/i,
  /cp[_\-\s]?content/i,
  /illegal.?content/i,
  /pirat(ed?|ing)/i,
  /cracked.?(software|app|game)/i,
  /ransomware/i,
  /keylogger/i,
  /botnet/i,
  /darkweb/i,
  /hitman/i,
  /drugs.?market/i,
  /weapon.?manual/i,
];

/**
 * Text keywords that flag content inside readable files as illegal.
 * Only checked if the file is text-based and < 512 KB.
 */
const ILLEGAL_CONTENT_KEYWORDS: string[] = [
  'buy cocaine', 'buy heroin', 'buy meth', 'buy weapons illegally',
  'hire hitman', 'darknet market', 'child exploitation',
  'ransomware payload', 'exploit payload', 'botnet c2',
];

// Max file size: 100 MB
const MAX_FILE_SIZE = 100 * 1024 * 1024;

// ——— Malicious URL patterns ———
const SUSPICIOUS_URL_PATTERNS: RegExp[] = [
  /bit\.ly/i,          // Common phishing shortener (heuristic)
  /tinyurl\.com/i,
  /\.onion$/i,         // Tor hidden services
  /phish/i,
  /malware/i,
  /ransomware/i,
  /exploit/i,
  /darkweb/i,
  /stolen.?data/i,
  /illegal/i,
  /crack(ed)?/i,
  /warez/i,
  /\bcp\b|\bcsam\b/i,  // Child exploitation abbreviations
  /free.{0,10}iphone/i,
  /click.?here.?to.?win/i,
  /verify.?your.?account.?now/i,
  /confirm.?banking.?details/i,
  /sex/i,              // Adult content keywords
  /porn/i,
  /busty/i,
  /naked/i,
  /adult/i,
  /xxx/i,
  /nude/i,
  /escort/i,
  /strip/i,
  /dating/i,
  /webcam/i,
  /horny/i,
  /milf/i,
  /casino/i,           // Gambling keywords
  /bet/i,
  /gambling/i,
  /slot/i,
  /poker/i,
  /rummy/i,
  /teenpatti/i,
  /jackpot/i,
  /lottery/i,
  /login-update/i,     // Phishing/Scam expansion
  /secure-login/i,
  /update-account/i,
  /giftcard/i,
  /winner/i,
  /giveaway/i,
  /ddos/i,             // Hacking/Illegal
  /hacking-tool/i,
  /leak/i,
  /database-dump/i,
  /mod.?apk/i,         // Malicious Software & Piracy
  /cracked.?(app|software|game)/i,
  /apkrabi/i,
  /free.?download/i,
  /hack.?apk/i,
  /premium.?unlocked/i,
];

// ——— Blocked Domain List ———
// Use this for sites that hide illegal content behind "clean" URLs
const BLOCKED_DOMAINS = new Set<string>([
  'tranhluxury.com',
  'luxury-rummy-hidden.co', // example
  'filecr.com',             // Pirated software
  'getintopc.com',
  'oceanofgames.com',
  '1337x.to',               // Torrenting/Piracy
  'thepiratebay.org',
  'fitgirl-repacks.site',
  'apkmirror.com',
  'apkpure.com',
]);

export interface ScanResult {
  safe: boolean;
  illegal: boolean;
  reason?: string;
  fileType?: string;
  threatCount: number;
  threats: string[];
}

export interface UrlScanResult {
  safe: boolean;
  illegal: boolean;
  reason?: string;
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

async function readFileText(file: File, maxBytes = 512 * 1024): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) || '');
    reader.onerror = () => resolve('');
    reader.readAsText(file.slice(0, maxBytes));
  });
}

export async function scanFile(file: File): Promise<ScanResult> {
  const threats: string[] = [];
  let illegal = false;
  const fileType = file.type || 'application/octet-stream';

  // 1. Size check
  if (file.size > MAX_FILE_SIZE) {
    threats.push(`File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max is 100 MB.`);
  }
  if (file.size === 0) {
    threats.push('File is empty.');
  }

  // 2. Extension check
  const nameParts = file.name.split('.');
  const extension = nameParts.length > 1 ? nameParts[nameParts.length - 1].toLowerCase() : '';
  if (nameParts.length > 1 && BLOCKED_EXTENSIONS.has(extension)) {
    threats.push(`Unsafe extension detected: .${extension}`);
  }

  // 3. MIME type check
  if (file.type && DANGEROUS_MIMES.has(file.type)) {
    threats.push(`Dangerous MIME type: ${file.type}`);
  }

  // 4. Magic bytes check
  try {
    const header = await readFileHeader(file, 16);
    for (const sig of DANGEROUS_SIGNATURES) {
      if (sig.bytes.every((byte, i) => header[i] === byte)) {
        threats.push(`Malicious signature detected: ${sig.name}`);
      }
    }
  } catch {
    // Proceed if read fails
  }

  // 5. Illegal filename pattern check
  for (const pattern of ILLEGAL_FILENAME_PATTERNS) {
    if (pattern.test(file.name)) {
      threats.push(`Illegal content indicator in filename: "${file.name}"`);
      illegal = true;
      break;
    }
  }

  // 6. Illegal text content check (only for readable text files < 512 KB)
  const isTextReadable = file.type.startsWith('text/') || file.type === 'application/json';
  if (isTextReadable && file.size <= 512 * 1024) {
    try {
      const text = await readFileText(file);
      const lowerText = text.toLowerCase();
      for (const keyword of ILLEGAL_CONTENT_KEYWORDS) {
        if (lowerText.includes(keyword.toLowerCase())) {
          threats.push(`Illegal content keyword detected: "${keyword}"`);
          illegal = true;
          break;
        }
      }
    } catch {
      // Ignore text read errors
    }
  }

  const safe = threats.length === 0;
  return {
    safe,
    illegal,
    reason: safe ? undefined : threats.join(' | '),
    fileType,
    threatCount: threats.length,
    threats,
  };
}

import { supabase } from '@/integrations/supabase/client';

/**
 * Scans a URL for suspicious or illegal patterns.
 * Also calls the Google Safe Browsing API via Supabase Edge Function.
 */
export async function scanUrl(url: string): Promise<UrlScanResult> {
  const threats: string[] = [];
  let illegal = false;

  // Must be a valid-looking URL
  try {
    const parsed = new URL(url);

    // Block non-http(s) protocols
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      threats.push(`Blocked protocol: ${parsed.protocol}`);
    }

    // Check hostname and full URL against suspicious patterns
    const fullUrl = url.toLowerCase();
    const hostname = parsed.hostname.toLowerCase();

    // 1. Check Domain Blacklist (Hard Block, includes subdomains)
    const isBlacklisted = Array.from(BLOCKED_DOMAINS).some(domain => 
      hostname === domain || hostname.endsWith(`.${domain}`)
    );

    if (isBlacklisted) {
      threats.push(`Blacklisted domain detected: "${hostname}"`);
      illegal = true;
    }

    // 2. Check keyword patterns
    for (const pattern of SUSPICIOUS_URL_PATTERNS) {
      if (pattern.test(fullUrl)) {
        const isIllegal = /\.onion|darkweb|csam|\bcp\b|child.?exploit|illegal|sex|porn|busty|naked|adult|xxx|nude|escort|strip|dating|webcam|horny|milf|casino|bet|gambling|slot|poker|rummy|teenpatti|jackpot|lottery|login-update|secure-login|update-account|giftcard|winner|giveaway|ddos|hacking-tool|leak|database-dump|mod.?apk|cracked.?(app|software|game)|apkrabi|free.?download|hack.?apk|premium.?unlocked/i.test(fullUrl);
        threats.push(`Suspicious pattern detected in URL: "${pattern.source}"`);
        if (isIllegal) illegal = true;
      }
    }

    // IP-based URL (often phishing)
    const ipRegex = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (ipRegex.test(parsed.hostname)) {
      threats.push('URL points to a raw IP address (potential phishing).');
    }

    // 3. Optional: Call Google Safe Browsing API via Supabase Edge Function
    if (!illegal) { // Only call API if local checks say it's OK
      try {
        const { data, error } = await supabase.functions.invoke('scan-url', {
          body: { url: fullUrl }
        });
        
        if (error) {
          console.error("API Scanner Error:", error);
        } else if (data && !data.safe) {
          illegal = true;
          threats.push(...(data.threats || ['Google Safe Browsing flagged this URL']));
        }
      } catch (err) {
        console.error("Failed to reach scanner API:", err);
      }
    }

  } catch {
    threats.push('Invalid URL format.');
  }

  const safe = threats.length === 0;
  return { safe, illegal, reason: safe ? undefined : threats.join(' | '), threats };
}
