export const LOCAL_PERMISSIONS_KEY = 'suraksha_setu_edit_permissions';
export const LOCAL_FILES_KEY = 'suraksha_setu_edited_files';

interface PermissionEntry {
  canView: boolean;
  canDownload: boolean;
  canEdit: boolean;
}

interface EditedFileEntry {
  fileId: string;
  dataUrl: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  updatedAt: string;
}

// Get all permissions
const getPermissions = (): Record<string, PermissionEntry> => {
  try {
    const raw = localStorage.getItem(LOCAL_PERMISSIONS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.error('Failed to parse permissions', e);
    return {};
  }
};

// Save all permissions
const savePermissions = (perms: Record<string, PermissionEntry>) => {
  try {
    localStorage.setItem(LOCAL_PERMISSIONS_KEY, JSON.stringify(perms));
  } catch (e) {
    console.error('Failed to save permissions', e);
  }
};

// Set permissions for a file
export const setRecipientPermissions = (fileId: string, perms: PermissionEntry) => {
  const allPerms = getPermissions();
  allPerms[fileId] = perms;
  savePermissions(allPerms);
};

// Legacy support for setEditPermission
export const setEditPermission = (fileId: string, canEdit: boolean) => {
  const allPerms = getPermissions();
  const current = allPerms[fileId] || { canView: true, canDownload: true, canEdit: false };
  allPerms[fileId] = { ...current, canEdit };
  savePermissions(allPerms);
};

// Get permissions for a file
export const getRecipientPermissions = (fileId: string): PermissionEntry => {
  const allPerms = getPermissions();
  return allPerms[fileId] || { canView: true, canDownload: true, canEdit: false };
};

// Get edit permission for a file (legacy support)
export const getEditPermission = (fileId: string): boolean => {
  return getRecipientPermissions(fileId).canEdit;
};

// Toggle edit permission (legacy support)
export const toggleEditPermission = (fileId: string): boolean => {
  const allPerms = getPermissions();
  const current = allPerms[fileId] || { canView: true, canDownload: true, canEdit: false };
  const newValue = !current.canEdit;
  allPerms[fileId] = { ...current, canEdit: newValue };
  savePermissions(allPerms);
  return newValue;
};

// --- Permission String Encoding (for URL sharing) ---

export const encodePermissions = (perms: PermissionEntry): string => {
  const v = perms.canView ? '1' : '0';
  const d = perms.canDownload ? '1' : '0';
  const e = perms.canEdit ? '1' : '0';
  return `v${v}d${d}e${e}`;
};

export const decodePermissions = (str: string): PermissionEntry => {
  const perms: PermissionEntry = { canView: true, canDownload: true, canEdit: false };
  if (!str) return perms;

  const vMatch = str.match(/v([01])/);
  const dMatch = str.match(/d([01])/);
  const eMatch = str.match(/e([01])/);

  if (vMatch) perms.canView = vMatch[1] === '1';
  if (dMatch) perms.canDownload = dMatch[1] === '1';
  if (eMatch) perms.canEdit = eMatch[1] === '1';

  return perms;
};

// --- Edited Files ---

// Get all edited files
export const getEditedFiles = (): Record<string, EditedFileEntry> => {
  try {
    const raw = localStorage.getItem(LOCAL_FILES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.error('Failed to parse edited files', e);
    return {};
  }
};

// Save a newly edited file content (Base64)
export const saveEditedFile = (
  fileId: string,
  dataUrl: string,
  fileName: string,
  fileSize: number,
  fileType: string
) => {
  try {
    const files = getEditedFiles();
    files[fileId] = {
      fileId,
      dataUrl,
      fileName,
      fileSize,
      fileType,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(LOCAL_FILES_KEY, JSON.stringify(files));
  } catch (e) {
    console.error('Failed to save edited file', e);
  }
};

// Get an edited file if it exists
export const getEditedFile = (fileId: string): EditedFileEntry | null => {
  const files = getEditedFiles();
  return files[fileId] || null;
};
