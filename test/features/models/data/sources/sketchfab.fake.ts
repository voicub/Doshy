import type { Failure, ImportOk, SearchHit, SearchPage, SearchParams } from '@/features/models/domain/model-library.model';
import type { ISketchfabGateway } from '@/features/models/domain/sketchfab.gateway.interface';

/** A Sketchfab gateway that answers what the test sets and remembers what it was asked. */
export class FakeSketchfab implements ISketchfabGateway {
  token = false;
  reply: SearchPage | Failure = { hits: [], next: null, canDownload: false };
  result: ImportOk | Failure | null = null;
  searched: SearchParams[] = [];
  downloaded: string[] = [];

  hasToken() {
    return this.token;
  }

  async search(p: SearchParams) {
    this.searched.push(p);
    return this.reply;
  }

  async download(uid: string) {
    this.downloaded.push(uid);
    return this.result as ImportOk | Failure;
  }
}

export const sfHit = (over: Partial<SearchHit> = {}): SearchHit => ({
  uid: 'a'.repeat(32),
  name: 'Sofa',
  author: 'Ann',
  authorUrl: 'https://sketchfab.com/ann',
  license: { slug: 'cc0', label: 'CC0' },
  faces: 1200,
  glbBytes: 5000,
  thumb: 'https://media.sketchfab.com/t.jpg',
  url: 'https://sketchfab.com/3d-models/sofa',
  tags: ['sofa'],
  likes: 3,
  views: 40,
  published: '2024-01-02',
  textures: 2,
  textureMax: 1024,
  ...over,
});
