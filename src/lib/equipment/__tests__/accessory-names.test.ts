import { splitAccessoryNames } from '../accessory-names';

describe('splitAccessoryNames', () => {
  it('splits on comma, semicolon and new line and trims', () => {
    expect(splitAccessoryNames(' Pin, Sạc;Túi\nDây ')).toEqual(['Pin', 'Sạc', 'Túi', 'Dây']);
  });
  it('drops empty items', () => {
    expect(splitAccessoryNames(',, ;')).toEqual([]);
  });
});
