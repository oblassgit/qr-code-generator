const form = document.querySelector('#qr-form');
const input = document.querySelector('#content');
const canvas = document.querySelector('#qr-code');
const placeholder = document.querySelector('#placeholder');
const download = document.querySelector('#download');
const status = document.querySelector('#status');
const format = document.querySelector('#format');
const resolution = document.querySelector('#resolution');
const exportHint = document.querySelector('#export-hint');
let generatedQr = null;

function clearResult() {
  generatedQr = null;
  canvas.hidden = true;
  placeholder.hidden = false;
  download.disabled = true;
  canvas.width = canvas.height = 0;
  input.removeAttribute('aria-invalid');
  status.textContent = '';
  status.classList.remove('error');
}

input.addEventListener('input', clearResult);

format.addEventListener('change', () => {
  resolution.disabled = format.value === 'svg';
  if (format.value === 'svg') {
    exportHint.textContent = 'SVG scales to any size and has a transparent background. Place it on a light background.';
  } else if (format.value === 'jpg') {
    exportHint.textContent = 'JPG has a white background. Resolution is in pixels.';
  } else {
    exportHint.textContent = 'PNG has a transparent background. Place it on a light background.';
  }
});

function renderQr(qr, target, size, background) {
  const modules = qr.getModuleCount();
  const scale = Math.floor(size / (modules + 8));
  const offset = Math.floor((size - modules * scale) / 2);
  target.width = target.height = size;
  const context = target.getContext('2d');
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, size, size);
  }
  context.fillStyle = '#000000';
  for (let row = 0; row < modules; row++) {
    for (let column = 0; column < modules; column++) {
      if (qr.isDark(row, column)) {
        context.fillRect(offset + column * scale, offset + row * scale, scale, scale);
      }
    }
  }
}

function createSvg(qr) {
  const modules = qr.getModuleCount();
  const size = modules + 8;
  const cells = [];
  for (let row = 0; row < modules; row++) {
    for (let column = 0; column < modules; column++) {
      if (qr.isDark(row, column)) {
        cells.push(`M${column + 4} ${row + 4}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#000000" d="${cells.join('')}"/></svg>`;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearResult();

  if (!input.value.trim()) {
    input.setAttribute('aria-invalid', 'true');
    status.textContent = 'Add a link or some text to generate your QR code.';
    status.classList.add('error');
    input.focus();
    return;
  }

  try {
    const qr = qrcode(0, 'M');
    qr.addData(input.value, 'Byte');
    qr.make();

    const modules = qr.getModuleCount();
    const quietZone = 4;
    const scale = Math.max(4, Math.ceil(768 / (modules + quietZone * 2)));
    renderQr(qr, canvas, (modules + quietZone * 2) * scale, '#ffffff');

    generatedQr = qr;
    canvas.hidden = false;
    placeholder.hidden = true;
    download.disabled = false;
    status.textContent = 'QR code ready.';
  } catch {
    clearResult();
    status.textContent = 'Could not create this QR code. Try shorter text and generate again.';
    status.classList.add('error');
  }
});

download.addEventListener('click', async () => {
  if (download.disabled || !generatedQr) return;
  const qr = generatedQr;
  const extension = format.value;
  try {
    let blob;
    if (extension === 'svg') {
      blob = new Blob([createSvg(qr)], { type: 'image/svg+xml' });
    } else {
      const image = document.createElement('canvas');
      renderQr(qr, image, Number(resolution.value), extension === 'jpg' ? '#ffffff' : null);
      blob = await new Promise((resolve, reject) => {
        image.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('Image export failed'));
        }, extension === 'jpg' ? 'image/jpeg' : 'image/png', 1);
      });
    }
    if (qr !== generatedQr) return;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `qr-code.${extension}`;
    link.href = url;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      // Allow the browser to start reading the download before releasing it.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    status.textContent = 'Download ready.';
    status.classList.remove('error');
  } catch {
    if (qr !== generatedQr) return;
    status.textContent = 'Could not download the QR code. Please try again.';
    status.classList.add('error');
  }
});
