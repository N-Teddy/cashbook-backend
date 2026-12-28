import { storedFileRef } from './stored-file';

describe('storedFileRef', () => {
  it('reads the id back from an image and from a document URL', () => {
    expect(
      storedFileRef(
        'https://res.cloudinary.com/demo/image/upload/v1700000000/people/avatars/ab12.jpg',
      ),
    ).toEqual({ cloud: 'demo', publicId: 'people/avatars/ab12', resourceType: 'image' });
    expect(
      storedFileRef(
        'https://res.cloudinary.com/demo/raw/upload/v1700000000/transactions/attachments/cd34.pdf',
      ),
    ).toEqual({
      cloud: 'demo',
      publicId: 'transactions/attachments/cd34.pdf',
      resourceType: 'raw',
    });
  });

  it('ignores what is not a stored file', () => {
    expect(storedFileRef('https://example.com/image/upload/v1/x.jpg')).toBeNull();
    expect(storedFileRef('travel')).toBeNull();
    expect(storedFileRef(null)).toBeNull();
  });
});
