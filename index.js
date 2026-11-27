const form = document.querySelector('#qr-form');
const input = document.querySelector('#content');
const canvas = document.querySelector('#qr-code');
const placeholder = document.querySelector('#placeholder');
const download = document.querySelector('#download');
const status = document.querySelector('#status');

function clearResult() {
  canvas.hidden = true;
  placeholder.hidden = false;
  download.disabled = true;
  canvas.width = canvas.height = 0;
  input.removeAttribute('aria-invalid');
  status.textContent = '';
  status.classList.remove('error');
}

input.addEventListener('input', clearResult);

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
    canvas.width = canvas.height = (modules + quietZone * 2) * scale;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000000';
    for (let row = 0; row < modules; row++) {
      for (let column = 0; column < modules; column++) {
        if (qr.isDark(row, column)) {
          context.fillRect((column + quietZone) * scale, (row + quietZone) * scale, scale, scale);
        }
      }
    }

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

download.addEventListener('click', () => {
  if (download.disabled) return;
  const link = document.createElement('a');
  link.download = 'qr-code.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
});
