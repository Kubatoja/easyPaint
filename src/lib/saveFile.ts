interface SavePickerOptions {
  id?: string;
  suggestedName?: string;
  startIn?: 'downloads' | 'pictures' | 'documents' | 'desktop';
  types?: { description: string; accept: Record<string, string[]> }[];
}

declare global {
  interface Window {
    /** Chrome and Edge only; Safari and Firefox do not have it. */
    showSaveFilePicker?: (options?: SavePickerOptions) => Promise<FileSystemFileHandle>;
  }
}

export function canPickLocation() {
  return typeof window.showSaveFilePicker === 'function';
}

/** The system "Save as" window. Resolves to null when it is dismissed. */
export async function pickPngFile(name: string): Promise<FileSystemFileHandle | null> {
  try {
    return (
      (await window.showSaveFilePicker?.({
        // The browser reopens the folder last used under this id.
        id: 'easypaint',
        suggestedName: `${name}.png`,
        startIn: 'pictures',
        types: [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }],
      })) ?? null
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

export async function writeFile(handle: FileSystemFileHandle, blob: Blob) {
  const stream = await handle.createWritable();
  await stream.write(blob);
  await stream.close();
}

export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
