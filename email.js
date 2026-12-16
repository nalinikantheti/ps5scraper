import { url } from './stock.js';

export function restockHtml(simulate, checkedAt) {
  return `<div style="font:16px/1.5 Arial,sans-serif;color:#152238">
    <h2>${simulate ? 'Simulation only — stock was not checked' : 'Your PS5 bundle is in stock'}</h2>
    <p>Refurbished PS5 Digital Slim + Cosmic Red DualSense</p>
    <a href="${url}" style="display:inline-block;background-color:#00439c;color:#ffffff;padding:14px 28px;border-radius:24px;font-weight:bold;text-decoration:none">BUY IT NOW</a>
    <p style="font-size:14px">Opens PlayStation Direct. ${simulate ? '' : 'Checked at ' + checkedAt}</p>
  </div>`;
}
