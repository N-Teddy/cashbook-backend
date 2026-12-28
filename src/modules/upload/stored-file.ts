export interface StoredFileRef {
  cloud: string;
  publicId: string;
  resourceType: 'image' | 'raw';
}

/** What Cloudinary needs to delete a file, read back from the URL we stored. Null: not one of its URLs. */
export function storedFileRef(url: string | null | undefined): StoredFileRef | null {
  const m =
    /^https:\/\/res\.cloudinary\.com\/([^/]+)\/(image|raw)\/upload\/(?:v\d+\/)?([^?#]+)/.exec(
      url ?? '',
    );
  if (!m) return null;
  const resourceType = m[2] as 'image' | 'raw';
  // An image's id has no extension; a document's id keeps it.
  const publicId = resourceType === 'image' ? m[3].replace(/\.[^./]+$/, '') : m[3];
  return { cloud: m[1], publicId, resourceType };
}
