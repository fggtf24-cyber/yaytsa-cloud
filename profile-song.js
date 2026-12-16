export const SONG_UPLOAD_MAX = 15 * 1024 * 1024;
export const SONG_MAX = 5 * 1024 * 1024;
export const SONG_CHUNK = 640 * 1024;
export const SONG_SLOTS = Math.ceil(SONG_MAX / SONG_CHUNK);
export const songPartCount = size => Math.ceil(size / SONG_CHUNK);
export const songTitle = name => String(name || '').replace(/\.mp3$/i, '').trim().slice(0, 100);
export const mp3Header = bytes => bytes.length >= 3 && (
  bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51 ||
  bytes[0] === 255 && (bytes[1] & 224) === 224 && (bytes[1] & 6) !== 0
);
export function validSong(song) {
  return typeof song?.title === 'string' && song.title.trim().length > 0 && song.title.length <= 100
    && typeof song.version === 'string' && /^[a-f0-9]{32}$/.test(song.version)
    && Number.isInteger(song.bytes) && song.bytes > 0 && song.bytes <= SONG_MAX
    && song.parts === songPartCount(song.bytes);
}
