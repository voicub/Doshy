import { beforeEach, describe, expect, it } from 'vitest';
import { PDF_MESSAGE, TOO_BIG_MESSAGE } from '@/features/trace/domain/trace-upload.utils';
import { TraceImportService } from '@/features/trace/data/trace-import.service';
import { FakeTraceImagesRepository } from '@test/features/trace/domain/trace-images.repository.fake';

// Decoding and canvas work need a browser; what runs without one is the checking around it and the stored picture lookup.
describe('TraceImportService', () => {
  let images: FakeTraceImagesRepository;
  let service: TraceImportService;
  beforeEach(() => {
    images = new FakeTraceImagesRepository();
    service = new TraceImportService(images);
  });

  it('refuses a PDF with the plain message and stores nothing', async () => {
    const got = await service.importFile(new File(['x'], 'plan.pdf', { type: 'application/pdf' }), null);
    expect(got).toEqual({ ok: false, message: PDF_MESSAGE });
    expect(images.calls).toEqual([]);
  });

  it('refuses a file over the size cap before decoding it', async () => {
    const big = new File(['x'], 'plan.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 41 * 1024 * 1024 });
    expect(await service.importFile(big, null)).toEqual({ ok: false, message: TOO_BIG_MESSAGE });
  });

  it('says the picture could not be opened when nothing can decode it', async () => {
    const got = await service.importFile(new File(['x'], 'plan.png', { type: 'image/png' }), null);
    expect(got).toMatchObject({ ok: false, message: expect.stringContaining('could not be opened') });
    expect(images.callsTo('putImage')).toEqual([]);
  });

  it('has no pixels for a picture the server does not have', async () => {
    expect(await service.readPixels('gone')).toBeNull();
    expect(images.callsTo('getFile')[0].args).toEqual(['gone']);
  });

  it('lets a server failure out of readPixels, for the use case to word', async () => {
    images.failNext('getFile', new Error('offline'));
    await expect(service.readPixels('x')).rejects.toThrow('offline');
  });
});
