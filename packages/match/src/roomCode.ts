const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const DEFAULT_ROOM_CODE_LENGTH = 5;

export function generateRoomCode(
  random: () => number,
  length = DEFAULT_ROOM_CODE_LENGTH,
): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    const index = Math.min(
      Math.floor(random() * ROOM_CODE_ALPHABET.length),
      ROOM_CODE_ALPHABET.length - 1,
    );
    const char = ROOM_CODE_ALPHABET[index];
    if (char === undefined) {
      throw new Error("Room code alphabet index out of range");
    }
    code += char;
  }
  return code;
}

export function isValidRoomCode(
  code: string,
  length = DEFAULT_ROOM_CODE_LENGTH,
): boolean {
  if (code.length !== length) return false;
  for (const char of code) {
    if (!ROOM_CODE_ALPHABET.includes(char)) return false;
  }
  return true;
}
