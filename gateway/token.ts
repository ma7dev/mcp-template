const encoder = new TextEncoder();
export async function sealToken(
  token: string,
  user: string,
  url: string,
  secret: string,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    await crypto.subtle.digest("SHA-256", encoder.encode(secret)),
    "AES-GCM",
    false,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode(JSON.stringify([user, url])),
    },
    key,
    encoder.encode(token),
  );
  return JSON.stringify({
    iv: Array.from(iv),
    data: Array.from(new Uint8Array(encrypted)),
  });
}
export async function openToken(
  value: string,
  user: string,
  url: string,
  secret: string,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    await crypto.subtle.digest("SHA-256", encoder.encode(secret)),
    "AES-GCM",
    false,
    ["decrypt"],
  );
  const data = JSON.parse(value);
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: new Uint8Array(data.iv),
        additionalData: encoder.encode(JSON.stringify([user, url])),
      },
      key,
      new Uint8Array(data.data),
    ),
  );
}
