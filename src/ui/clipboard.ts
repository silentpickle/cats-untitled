/** Copies `text`; false when it could not, so the caller can show the text instead. */
export async function copyToClipboard(text: string): Promise<boolean> {
  // Missing on pages not served over HTTPS, whatever the DOM types say.
  const { clipboard } = navigator as { readonly clipboard?: Clipboard };
  if (clipboard === undefined) return false;
  return clipboard.writeText(text).then(
    () => true,
    () => false,
  );
}
