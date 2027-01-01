import { createHmac } from 'node:crypto';

export function getIceServers(userId) {
  const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  const urls = (process.env.TURN_URLS ?? '')
    .split(',')
    .map(url => url.trim())
    .filter(url => /^turns?:[^\s]+$/i.test(url));
  const secret = process.env.TURN_SHARED_SECRET;

  if (urls.length && secret) {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const username = `${expiresAt}:${userId}`;
    const credential = createHmac('sha1', secret).update(username).digest('base64');
    iceServers.push({ urls, username, credential });
  }

  return iceServers;
}
