/** Faylni API'ga JSON ichida yuborish uchun (bo'laklab: katta faylda String.fromCharCode stek chegarasidan oshadi) */
export async function fileBase64(f: File): Promise<{ fileName: string; base64: string }> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { fileName: f.name, base64: btoa(bin) };
}
