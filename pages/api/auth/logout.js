import { buildClearAuthCookie } from '../../../lib/auth';

export default function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }
  res.setHeader('Set-Cookie', buildClearAuthCookie());
  return res.status(200).json({ ok: true, message: "Logout successful" });
}
