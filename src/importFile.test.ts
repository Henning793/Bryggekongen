import { describe, expect, it } from 'vitest';
import { importKind } from './importFile';

describe('importKind', () => {
  it('kjenner igjen bilder og PDF', () => {
    expect(importKind({ name: 'side.jpg', type: 'image/jpeg' })).toBe('image');
    expect(importKind({ name: 'oppskrift.pdf', type: 'application/pdf' })).toBe('pdf');
  });
  it('bruker filendelsen når typen mangler', () => {
    expect(importKind({ name: 'Oppskrift.PDF', type: '' })).toBe('pdf');
    expect(importKind({ name: 'IMG_1.HEIC', type: '' })).toBe('image');
  });
  it('avviser andre filer', () => {
    expect(importKind({ name: 'notat.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toBeNull();
  });
});
