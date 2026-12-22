import html from '../conectar-windows-content.html?raw';
import { protectedHtml } from '../../lib/protected-html.mjs';
export const GET = (req) => protectedHtml(req, html);
