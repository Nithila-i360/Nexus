import { toCanvas } from 'html-to-image';

const SCALE = 2;
const PAD = 16 * SCALE;
const HEADER_HEIGHT = 44 * SCALE;

/** Anything marked `data-share-exclude` (buttons, copy icons) is left out of
 *  the picture; they mean nothing in a screenshot. */
const isIncluded = (node: HTMLElement) =>
  !(node instanceof HTMLElement && node.dataset.shareExclude !== undefined);

/** PNG of a card with its gate and site name on a strip above it.
 *  The strip is drawn on the canvas, not added to the live page, so the card
 *  on screen never jumps while it renders. */
export async function renderCardPng(
  node: HTMLElement,
  { gateName, siteName }: { gateName: string; siteName?: string },
): Promise<Blob> {
  const page = getComputedStyle(document.body);
  const background =
    page.backgroundColor === 'rgba(0, 0, 0, 0)' ? '#fff' : page.backgroundColor;

  const card = await toCanvas(node, {
    pixelRatio: SCALE,
    backgroundColor: background,
    filter: isIncluded,
  });

  const canvas = document.createElement('canvas');
  canvas.width = card.width + PAD * 2;
  canvas.height = card.height + HEADER_HEIGHT + PAD * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = page.color;
  ctx.textBaseline = 'top';
  ctx.font = `600 ${15 * SCALE}px ${page.fontFamily}`;
  ctx.fillText(gateName, PAD, PAD);
  if (siteName) {
    ctx.globalAlpha = 0.6;
    ctx.font = `${13 * SCALE}px ${page.fontFamily}`;
    ctx.fillText(siteName, PAD, PAD + 22 * SCALE);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(card, PAD, PAD + HEADER_HEIGHT);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('PNG encoding failed.')),
      'image/png',
    ),
  );
}

/** Puts a PNG on the clipboard and says whether it worked. The PNG is a
 *  promise so Safari keeps the click's permission while it renders. Browsers
 *  that can't copy images get a download instead. */
export async function copyPng(
  png: Promise<Blob>,
  filename: string,
): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    try {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await png);
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      // Rendering itself failed: nothing to copy or download.
    }
    return false;
  }
}
