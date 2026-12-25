import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MirrDatabase } from './db';
import { createEntriesService } from './entries';

describe('entries service', () => {
  let db: MirrDatabase;
  let service: ReturnType<typeof createEntriesService>;

  beforeEach(() => {
    db = new MirrDatabase(`mirr-test-${Math.random().toString(36).slice(2)}`);
    service = createEntriesService(db);
  });

  afterEach(async () => {
    await db.delete();
  });

  it('enforces one entry per calendar date and preserves id and createdAt on update', async () => {
    const first = await service.saveEntry({
      date: '2026-12-20',
      content: 'First draft',
      promptId: 'how-was-my-day',
    });
    expect(first).not.toBeNull();

    const second = await service.saveEntry({
      date: '2026-12-20',
      content: 'Updated draft',
    });
    expect(second).not.toBeNull();
    expect(second?.id).toBe(first?.id);
    expect(second?.createdAt).toBe(first?.createdAt);
    expect(second?.promptId).toBe('how-was-my-day');

    const all = await service.getAllEntries();
    expect(all).toHaveLength(1);
    expect(all[0]?.content).toBe('Updated draft');
  });

  it('never creates empty or whitespace-only entries, and removes existing entry when cleared', async () => {
    const empty = await service.saveEntry({ date: '2026-12-21', content: '   \n  ' });
    expect(empty).toBeNull();
    expect(await service.getAllEntries()).toHaveLength(0);

    await service.saveEntry({ date: '2026-12-21', content: 'Hello page' });
    expect(await service.getAllEntries()).toHaveLength(1);

    const cleared = await service.saveEntry({ date: '2026-12-21', content: '   ' });
    expect(cleared).toBeNull();
    expect(await service.getAllEntries()).toHaveLength(0);
  });

  it('serializes overlapping writes so an older save cannot overwrite newer text', async () => {
    const p1 = service.saveEntry({ date: '2026-12-22', content: 'v1 old' });
    const p2 = service.saveEntry({ date: '2026-12-22', content: 'v2 newer' });
    const p3 = service.saveEntry({ date: '2026-12-22', content: 'v3 latest' });

    await Promise.all([p1, p2, p3]);

    const saved = await service.getEntryByDate('2026-12-22');
    expect(saved?.content).toBe('v3 latest');
    expect(await service.getAllEntries()).toHaveLength(1);
  });

  it('preserves distinct fields when partial saves overlap in flight', async () => {
    const pText = service.saveEntry({ date: '2026-12-25', content: 'Fresh text' });
    const pSketch = service.saveEntry({
      date: '2026-12-25',
      content: 'Fresh text',
      sketchDataUrl: 'data:image/png;base64,c2tldGNoMTIz',
      tags: ['Morning'],
    });
    const pTag = service.saveEntry({
      date: '2026-12-25',
      content: 'Fresh text',
      sealedUntil: '2027-01-01',
    });

    await Promise.all([pText, pSketch, pTag]);

    const saved = await service.getEntryByDate('2026-12-25');
    expect(saved?.content).toBe('Fresh text');
    expect(saved?.sketchDataUrl).toBe('data:image/png;base64,c2tldGNoMTIz');
    expect(saved?.tags).toEqual(['Morning']);
    expect(saved?.sealedUntil).toBe('2027-01-01');
  });

  it('serializes delete after save so a stale save cannot resurrect a deleted entry', async () => {
    const savePromise = service.saveEntry({ date: '2026-12-23', content: 'temp' });
    const deletePromise = service.deleteEntry('2026-12-23');
    await Promise.all([savePromise, deletePromise]);

    expect(await service.getEntryByDate('2026-12-23')).toBeUndefined();
  });

  it('counts entries per month and searches by content and date', async () => {
    await service.saveEntry({ date: '2026-11-30', content: 'Quiet autumn walk' });
    await service.saveEntry({ date: '2026-12-01', content: 'Morning coffee and rain' });
    await service.saveEntry({ date: '2026-12-10', content: 'Finished reading a book' });

    expect(await service.getMonthlyCount('2026-12')).toBe(2);
    expect(await service.getMonthlyCount('2026-11')).toBe(1);
    expect((await service.getLatestEntry())?.date).toBe('2026-12-10');

    const byWord = await service.searchEntries('coffee');
    expect(byWord.map((e) => e.date)).toEqual(['2026-12-01']);

    const byDate = await service.searchEntries('2026-11');
    expect(byDate.map((e) => e.date)).toEqual(['2026-11-30']);
  });

  it('preserves sealedUntil on edits, hides sealed content from search, and supports unsealing', async () => {
    await service.saveEntry({
      date: '2026-12-20',
      content: 'Secret birthday wish',
      sealedUntil: '2027-05-01',
    });

    const updated = await service.saveEntry({
      date: '2026-12-20',
      content: 'Secret birthday wish edited',
    });
    expect(updated?.sealedUntil).toBe('2027-05-01');

    // Hidden from content search while sealed
    expect(await service.searchEntries('birthday', '2026-12-24')).toHaveLength(0);

    // Unsealing exposes it again
    const unsealed = await service.unsealEntry('2026-12-20');
    expect(unsealed?.sealedUntil).toBeUndefined();
    expect(await service.searchEntries('birthday', '2026-12-24')).toHaveLength(1);
  });

  it('saves sketch-only pages and preserves sketch when editing text', async () => {
    const saved = await service.saveEntry({
      date: '2026-12-24',
      content: '',
      sketchDataUrl: 'data:image/png;base64,YWJjMTIz',
    });
    expect(saved).not.toBeNull();
    expect(saved?.sketchDataUrl).toBe('data:image/png;base64,YWJjMTIz');

    const withText = await service.saveEntry({
      date: '2026-12-24',
      content: 'Caption for my sketch',
    });
    expect(withText?.sketchDataUrl).toBe('data:image/png;base64,YWJjMTIz');

    // Clearing both text and sketch removes entry cleanly
    const cleared = await service.saveEntry({
      date: '2026-12-24',
      content: '',
      sketchDataUrl: null,
    });
    expect(cleared).toBeNull();
    expect(await service.getEntryByDate('2026-12-24')).toBeUndefined();
  });

  it('persists sketchPosition when reordering doodle above or below text', async () => {
    const top = await service.saveEntry({
      date: '2026-12-24',
      content: 'Note text',
      sketchDataUrl: 'data:image/png;base64,eHl6',
      sketchPosition: 'top',
    });
    expect(top?.sketchPosition).toBe('top');

    const bottom = await service.saveEntry({
      date: '2026-12-24',
      content: 'Note text',
      sketchPosition: 'bottom',
    });
    expect(bottom?.sketchPosition).toBe('bottom');
    expect(bottom?.sketchDataUrl).toBe('data:image/png;base64,eHl6');
  });

  it('persists annotationDataUrl over text and cleans up when all layers are cleared', async () => {
    await service.saveEntry({
      date: '2026-12-24',
      content: 'Highlighted memory',
      annotationDataUrl: 'data:image/png;base64,aW5rOTk5',
    });

    const edited = await service.saveEntry({
      date: '2026-12-24',
      content: 'Highlighted memory edited',
    });
    expect(edited?.annotationDataUrl).toBe('data:image/png;base64,aW5rOTk5');

    const cleared = await service.saveEntry({
      date: '2026-12-24',
      content: '',
      annotationDataUrl: null,
    });
    expect(cleared).toBeNull();
    expect(await service.getEntryByDate('2026-12-24')).toBeUndefined();
  });

  it('stores text-anchored blockAnnotations and prunes them when content is cleared', async () => {
    const saved = await service.saveEntry({
      date: '2026-12-24',
      content: 'Circle me',
      blockAnnotations: [
        {
          blockIndex: 0,
          textSnapshot: 'Circle me',
          strokes: [
            {
              id: 's1',
              tool: 'pen',
              color: '#2f54c4',
              width: 2.6,
              alpha: 0.96,
              points: [
                { x: 0.1, y: 0.2 },
                { x: 0.6, y: 0.8 },
              ],
            },
          ],
        },
      ],
    });
    expect(saved?.blockAnnotations).toHaveLength(1);

    const cleared = await service.saveEntry({
      date: '2026-12-24',
      content: '',
      blockAnnotations: saved?.blockAnnotations,
    });
    expect(cleared).toBeNull();
    expect(await service.getEntryByDate('2026-12-24')).toBeUndefined();
  });

  it('merges and replaces imported backups atomically without duplicating dates', async () => {
    await service.saveEntry({ date: '2026-12-01', content: 'Local older' });
    await service.saveEntry({ date: '2026-12-02', content: 'Local newer' });

    const localTwo = await service.getEntryByDate('2026-12-02');
    const now = Date.now();

    const mergeResult = await service.importEntries(
      [
        {
          id: 'imp-1',
          date: '2026-12-01',
          content: 'Backup newer',
          createdAt: now - 1000,
          updatedAt: now + 5000,
        },
        {
          id: 'imp-2',
          date: '2026-12-02',
          content: 'Backup older',
          createdAt: (localTwo?.createdAt ?? now) - 5000,
          updatedAt: (localTwo?.updatedAt ?? now) - 5000,
        },
        {
          id: 'imp-3',
          date: '2026-12-03',
          content: 'Brand new page',
          createdAt: now,
          updatedAt: now,
        },
      ],
      'merge',
    );

    expect(mergeResult).toEqual({ imported: 2, skipped: 1 });
    expect((await service.getEntryByDate('2026-12-01'))?.content).toBe('Backup newer');
    expect((await service.getEntryByDate('2026-12-02'))?.content).toBe('Local newer');
    expect((await service.getEntryByDate('2026-12-03'))?.content).toBe('Brand new page');

    const replaceResult = await service.importEntries(
      [
        {
          id: 'rep-1',
          date: '2026-12-10',
          content: 'Only this entry',
          createdAt: now,
          updatedAt: now,
        },
      ],
      'replace',
    );
    expect(replaceResult).toEqual({ imported: 1, skipped: 0 });
    expect(await service.getAllEntries()).toHaveLength(1);
    expect((await service.getEntryByDate('2026-12-10'))?.content).toBe('Only this entry');
  });

  it('stores sketches as binary Blobs in assets table without inline Base64 bloat in entries', async () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const saved = await service.saveEntry({
      date: '2026-12-26',
      content: 'Blob test',
      sketchDataUrl: dataUrl,
    });
    expect(saved?.hasSketch).toBe(true);
    expect(saved?.sketchDataUrl).toBe(dataUrl);

    // Raw entry row in IndexedDB must NOT contain inline Base64 string!
    const rawRow = await db.entries.where('date').equals('2026-12-26').first();
    expect(rawRow?.hasSketch).toBe(true);
    expect(rawRow?.sketchDataUrl).toBeUndefined();

    // Asset table stores binary ArrayBuffer (cross-browser safe incl. iOS Safari)
    const assetRows = await db.assets.where('date').equals('2026-12-26').toArray();
    expect(assetRows).toHaveLength(1);
    expect(assetRows[0]?.bytes.byteLength).toBeGreaterThan(0);

    // getAllEntries stays lightweight; getAllEntriesWithAssets hydrates for backup export
    const lightweight = await service.getAllEntries();
    expect(lightweight[0]?.sketchDataUrl).toBeUndefined();
    const hydrated = await service.getAllEntriesWithAssets();
    expect(hydrated[0]?.sketchDataUrl).toBe(dataUrl);

    // Deleting entry removes its binary Blob too
    await service.deleteEntry('2026-12-26');
    expect(await db.assets.count()).toBe(0);
  });
});
