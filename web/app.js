import {
  loadImageToCanvas,
  rotateCanvas90,
  detectDocumentCorners,
  defaultInsetCorners,
  warpPerspectiveCrop,
  CornerEditor
} from '/print/cropper.js';
import { renderA4Preview, buildA4PdfBlob } from '/print/pdfBuilder.js';

const DOC_LABELS = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  dl: 'Driving Licence',
  voter_id: 'Voter ID',
  single_page: 'Single Page Document',
  photo: 'Photo Print'
};

const state = {
  step: 1,
  docType: 'aadhaar',
  panIncludeBack: false,
  activeSide: 'front', // 'front' | 'back'
  rawCanvases: { front: null, back: null },
  corners: { front: null, back: null },
  croppedBase: { front: null, back: null },
  confirmedSides: { front: null, back: null },
  enhance: { front: false, back: false },
  directPdfFile: null,
  directPdfPages: 1,
  sizeMode: 'actual',
  photoLayout: 'passport_6',
  copies: 1,
  colorMode: 'bw',
  pricing: { bwPriceInr: 5, colorPriceInr: 15, cafeName: 'Sonu Net Point' },
  orderId: null,
  pollTimer: null,
  webcamStream: null
};

const el = {
  announcer: document.getElementById('live-announcer'),
  cafeNameLabel: document.getElementById('cafe-name-label'),
  stepperItems: Array.from(document.querySelectorAll('#stepper li')),
  steps: {
    1: document.getElementById('step-1'),
    2: document.getElementById('step-2'),
    3: document.getElementById('step-3'),
    4: document.getElementById('step-4')
  },
  panOption: document.getElementById('pan-side-option'),
  panIncludeBack: document.getElementById('pan-include-back'),
  btnStartScan: document.getElementById('btn-start-scan'),
  btnBackTo1: document.getElementById('btn-back-to-1'),
  sidePills: document.getElementById('side-pills'),
  step2Heading: document.getElementById('step-2-heading'),
  step2Sub: document.getElementById('step-2-sub'),
  capturePicker: document.getElementById('capture-picker'),
  cropEditor: document.getElementById('crop-editor'),
  cropPreview: document.getElementById('crop-preview'),
  btnCamera: document.getElementById('btn-camera-capture'),
  btnGallery: document.getElementById('btn-gallery-pick'),
  btnLiveWebcam: document.getElementById('btn-live-webcam'),
  inputCamera: document.getElementById('input-camera'),
  inputGallery: document.getElementById('input-gallery'),
  cvStatusBadge: document.getElementById('cv-status-badge'),
  cropCanvas: document.getElementById('crop-canvas'),
  btnRotateImg: document.getElementById('btn-rotate-img'),
  btnResetCorners: document.getElementById('btn-reset-corners'),
  cornerTabs: Array.from(document.querySelectorAll('.corner-tab')),
  nudgeButtons: Array.from(document.querySelectorAll('.nudge-arrows button')),
  btnRetakeFromCrop: document.getElementById('btn-retake-from-crop'),
  btnApplyCrop: document.getElementById('btn-apply-crop'),
  croppedPreviewImg: document.getElementById('cropped-preview-img'),
  btnFilterOriginal: document.getElementById('btn-filter-original'),
  btnFilterEnhance: document.getElementById('btn-filter-enhance'),
  btnReadjustCorners: document.getElementById('btn-readjust-corners'),
  btnRetakeFromPreview: document.getElementById('btn-retake-from-preview'),
  btnConfirmSide: document.getElementById('btn-confirm-side'),
  btnBackTo2: document.getElementById('btn-back-to-2'),
  a4Sheet: document.getElementById('a4-sheet'),
  a4PreviewCanvas: document.getElementById('a4-preview-canvas'),
  pdfDirectCard: document.getElementById('pdf-direct-card'),
  pdfDirectName: document.getElementById('pdf-direct-name'),
  pdfDirectMeta: document.getElementById('pdf-direct-meta'),
  cardSizeFieldset: document.getElementById('card-size-fieldset'),
  photoLayoutFieldset: document.getElementById('photo-layout-fieldset'),
  rateBwLabel: document.getElementById('rate-bw-label'),
  rateColorLabel: document.getElementById('rate-color-label'),
  priceBreakdown: document.getElementById('price-breakdown'),
  priceTotal: document.getElementById('price-total'),
  uploadError: document.getElementById('upload-error'),
  btnPayPrint: document.getElementById('btn-pay-print'),
  orderIdDisplay: document.getElementById('order-id-display'),
  paymentPanel: document.getElementById('payment-panel'),
  payAmountDisplay: document.getElementById('pay-amount-display'),
  upiQrBox: document.getElementById('upi-qr-box'),
  upiQrContainer: document.getElementById('upi-qr-container'),
  btnUpiIntent: document.getElementById('btn-upi-intent'),
  btnYoupiCheckout: document.getElementById('btn-youpi-checkout'),
  mockPayPanel: document.getElementById('mock-pay-panel'),
  btnMockPay: document.getElementById('btn-mock-pay'),
  liveStatusPanel: document.getElementById('live-status-panel'),
  statusTimelineItems: Array.from(document.querySelectorAll('#status-timeline li')),
  terminalMessage: document.getElementById('terminal-message'),
  btnNewPrint: document.getElementById('btn-new-print'),
  cameraDialog: document.getElementById('camera-dialog'),
  webcamVideo: document.getElementById('webcam-video'),
  cameraError: document.getElementById('camera-error'),
  btnSnapWebcam: document.getElementById('btn-snap-webcam')
};

function announce(msg) {
  el.announcer.textContent = '';
  setTimeout(() => { el.announcer.textContent = msg; }, 50);
}

function requiredSides() {
  if (state.docType === 'aadhaar' || state.docType === 'dl' || state.docType === 'voter_id') {
    return ['front', 'back'];
  }
  if (state.docType === 'pan' && state.panIncludeBack) {
    return ['front', 'back'];
  }
  return ['front'];
}

function goToStep(stepNum) {
  state.step = stepNum;
  for (const [k, section] of Object.entries(el.steps)) {
    const active = Number(k) === stepNum;
    section.hidden = !active;
  }

  el.stepperItems.forEach((li) => {
    const n = Number(li.dataset.step);
    li.classList.toggle('done', n < stepNum);
    if (n === stepNum) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });

  const heading = el.steps[stepNum].querySelector('h1, h2');
  if (heading) heading.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderSidePills() {
  const sides = requiredSides();
  el.sidePills.innerHTML = '';
  sides.forEach((side) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'side-pill';
    if (side === state.activeSide) btn.classList.add('active');
    if (state.confirmedSides[side]) btn.classList.add('confirmed');
    const label = side === 'front' ? 'Front' : 'Back';
    btn.textContent = state.confirmedSides[side] ? `${label} ✓` : label;
    btn.addEventListener('click', () => {
      state.activeSide = side;
      openCaptureForSide(side);
    });
    el.sidePills.appendChild(btn);
  });
}

function showScanSubView(mode) {
  el.capturePicker.hidden = mode !== 'capture';
  el.cropEditor.hidden = mode !== 'crop';
  el.cropPreview.hidden = mode !== 'preview';
}

function openCaptureForSide(side) {
  state.activeSide = side;
  renderSidePills();
  const isTwoSided = requiredSides().length === 2;
  const sideTitle = side === 'front'
    ? (isTwoSided ? 'Front Side (Aage ka hissa) Scan Karein' : `${DOC_LABELS[state.docType]} Scan Karein`)
    : 'Back Side (Peeche ka hissa) Scan Karein';

  el.step2Heading.textContent = sideTitle;
  el.inputGallery.accept = state.docType === 'single_page'
    ? 'image/*,application/pdf'
    : 'image/*';
  el.step2Sub.textContent = state.docType === 'single_page'
    ? 'Photo click karein ya gallery se Image / PDF chunein'
    : 'Saaf roshni mein photo khinchein ya gallery se chunein';

  showScanSubView('capture');
  announce(sideTitle);
}

const cornerEditor = new CornerEditor(el.cropCanvas, (idx) => {
  el.cornerTabs.forEach((tab) => {
    tab.classList.toggle('active', Number(tab.dataset.corner) === idx);
  });
});

async function handleSelectedFile(file) {
  if (!file) return;

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    if (state.docType !== 'single_page') {
      alert('PDF upload sirf "Single Page Doc" option mein allowed hai.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      alert('PDF file 20 MB se chhoti honi chahiye.');
      return;
    }
    let pages = 1;
    if (window.PDFLib) {
      try {
        const bytes = await file.arrayBuffer();
        const doc = await window.PDFLib.PDFDocument.load(bytes);
        pages = Math.max(1, doc.getPageCount());
      } catch {
        alert('Yeh valid PDF file nahi lag rahi. Kripya sahi PDF chunein.');
        return;
      }
    }
    state.directPdfFile = file;
    state.directPdfPages = pages;
    state.confirmedSides.front = null;
    state.confirmedSides.back = null;
    openStep3();
    return;
  }

  state.directPdfFile = null;
  state.directPdfPages = 1;
  showScanSubView('crop');
  el.cvStatusBadge.textContent = 'Auto-detecting corners...';

  try {
    const canvas = await loadImageToCanvas(file, 1800);
    state.rawCanvases[state.activeSide] = canvas;
    const det = await detectDocumentCorners(canvas);
    state.corners[state.activeSide] = det.corners;
    cornerEditor.setImage(canvas, det.corners);
    el.cvStatusBadge.textContent = det.detected
      ? '✓ Document corners detected'
      : 'Manual corner adjust karein';
    announce(el.cvStatusBadge.textContent);
  } catch (err) {
    alert('Photo load karne mein problem aayi: ' + err.message);
    showScanSubView('capture');
  }
}

function renderCroppedSidePreview() {
  const side = state.activeSide;
  const raw = state.rawCanvases[side];
  const corners = state.corners[side];
  if (!raw || !corners) return;

  const enhance = state.enhance[side];
  const cropped = warpPerspectiveCrop(raw, corners, enhance);
  state.croppedBase[side] = cropped;
  el.croppedPreviewImg.src = cropped.toDataURL('image/jpeg', 0.92);

  el.btnFilterOriginal.classList.toggle('active', !enhance);
  el.btnFilterOriginal.setAttribute('aria-pressed', String(!enhance));
  el.btnFilterEnhance.classList.toggle('active', enhance);
  el.btnFilterEnhance.setAttribute('aria-pressed', String(enhance));
}

function updatePriceUi() {
  const rate = state.colorMode === 'color' ? state.pricing.colorPriceInr : state.pricing.bwPriceInr;
  const pages = state.directPdfFile ? state.directPdfPages : 1;
  const total = rate * state.copies * pages;
  el.rateBwLabel.textContent = `₹${state.pricing.bwPriceInr}`;
  el.rateColorLabel.textContent = `₹${state.pricing.colorPriceInr}`;
  const modeLabel = state.colorMode === 'color' ? 'Colour' : 'B/W';
  const copyWord = state.copies === 1 ? 'copy' : 'copies';
  const pageText = pages > 1 ? `${pages} pages × ` : '';
  el.priceBreakdown.textContent = `${pageText}${state.copies} ${copyWord} × ₹${rate} (${modeLabel})`;
  el.priceTotal.textContent = `₹${total}`;
  el.btnPayPrint.textContent = `💳 Pay & Print — ₹${total}`;
}

function openStep3() {
  goToStep(3);
  const isCard = ['aadhaar', 'pan', 'dl', 'voter_id'].includes(state.docType);
  const isPdf = Boolean(state.directPdfFile);

  el.cardSizeFieldset.hidden = !isCard || isPdf;
  el.photoLayoutFieldset.hidden = state.docType !== 'photo' || isPdf;
  el.a4Sheet.hidden = isPdf;
  el.pdfDirectCard.hidden = !isPdf;

  if (isPdf) {
    el.pdfDirectName.textContent = state.directPdfFile.name;
    el.pdfDirectMeta.textContent = `${state.directPdfPages} page(s) • ${(state.directPdfFile.size / 1024).toFixed(1)} KB • Ready to print`;
  } else {
    renderA4Preview(el.a4PreviewCanvas, state.confirmedSides, {
      docType: state.docType,
      sizeMode: state.sizeMode,
      photoLayout: state.photoLayout,
      colorMode: state.colorMode
    });
  }
  updatePriceUi();
}

async function fetchConfig() {
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      const cfg = await res.json();
      state.pricing = {
        bwPriceInr: Number(cfg.bwPriceInr) || 5,
        colorPriceInr: Number(cfg.colorPriceInr) || 15,
        cafeName: cfg.cafeName || 'Sonu Net Point'
      };
      if (el.cafeNameLabel) {
        el.cafeNameLabel.textContent = `${state.pricing.cafeName} — Self-Service Smart Print`;
      }
      updatePriceUi();
    }
  } catch {
    // Keep default pricing when offline / phase A standalone
  }
}

function updateTimelineUI(statusPayload) {
  const status = statusPayload.status;
  const isTerminalDeleted = status === 'deleted' && Boolean(statusPayload.printedAt);
  const isFailed = status === 'failed' || status === 'expired' || (status === 'deleted' && !statusPayload.printedAt);

  if (status === 'unpaid' || status === 'created' || status === 'payment_observed') {
    el.paymentPanel.hidden = false;
    el.liveStatusPanel.hidden = true;
    return;
  }

  el.paymentPanel.hidden = true;
  el.liveStatusPanel.hidden = false;

  const order = ['paid', 'printing', 'printed', 'deleted'];
  const currentIdx = isTerminalDeleted ? 3 : order.indexOf(status);

  el.statusTimelineItems.forEach((li) => {
    const idx = order.indexOf(li.dataset.state);
    li.classList.remove('active', 'done');
    if (isFailed) return;
    if (idx < currentIdx || isTerminalDeleted) {
      li.classList.add('done');
    } else if (idx === currentIdx) {
      li.classList.add('active');
    }
  });

  if (isTerminalDeleted) {
    el.terminalMessage.hidden = false;
    el.terminalMessage.className = 'terminal-banner success';
    el.terminalMessage.textContent = '✅ Print ho gaya! Aapka document aur saari photos delete kar di gayi hain.';
    el.btnNewPrint.hidden = false;
    stopStatusPolling();
    announce('Print complete and document deleted.');
  } else if (isFailed) {
    el.terminalMessage.hidden = false;
    el.terminalMessage.className = 'terminal-banner error';
    el.terminalMessage.textContent = statusPayload.refundedAt
      ? 'ℹ️ Order refund / cancel ho gaya hai aur file delete ho gayi hai.'
      : '⚠️ Print karne mein problem aayi. Counter par apna Order ID dikhayein.';
    el.btnNewPrint.hidden = false;
    stopStatusPolling();
  }
}

function stopStatusPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

function startStatusPolling(orderId) {
  stopStatusPolling();
  const poll = async () => {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`);
      if (!res.ok) return;
      const data = await res.json();
      updateTimelineUI(data);
    } catch {}
  };
  poll();
  state.pollTimer = setInterval(poll, 2000);
}

// Event Wiring
document.querySelectorAll('input[name="docType"]').forEach((radio) => {
  radio.addEventListener('change', (e) => {
    state.docType = e.target.value;
    el.panOption.hidden = state.docType !== 'pan';
  });
});

el.panIncludeBack.addEventListener('change', (e) => {
  state.panIncludeBack = e.target.checked;
});

el.btnStartScan.addEventListener('click', () => {
  state.rawCanvases = { front: null, back: null };
  state.corners = { front: null, back: null };
  state.croppedBase = { front: null, back: null };
  state.confirmedSides = { front: null, back: null };
  state.directPdfFile = null;
  goToStep(2);
  openCaptureForSide('front');
});

el.btnBackTo1.addEventListener('click', () => goToStep(1));
el.btnBackTo2.addEventListener('click', () => {
  goToStep(2);
  openCaptureForSide('front');
});

el.btnCamera.addEventListener('click', () => {
  el.inputCamera.value = '';
  el.inputCamera.click();
});

el.btnGallery.addEventListener('click', () => {
  el.inputGallery.value = '';
  el.inputGallery.click();
});

el.inputCamera.addEventListener('change', (e) => handleSelectedFile(e.target.files?.[0]));
el.inputGallery.addEventListener('change', (e) => handleSelectedFile(e.target.files?.[0]));

// Desktop webcam option when getUserMedia exists
if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && !window.matchMedia('(pointer: coarse)').matches) {
  el.btnLiveWebcam.hidden = false;
}

el.btnLiveWebcam.addEventListener('click', async () => {
  el.cameraError.hidden = true;
  el.cameraDialog.showModal();
  try {
    state.webcamStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    el.webcamVideo.srcObject = state.webcamStream;
  } catch (err) {
    el.cameraError.hidden = false;
    el.cameraError.textContent = 'Camera access nahi mila: ' + err.message;
  }
});

el.cameraDialog.addEventListener('close', () => {
  if (state.webcamStream) {
    state.webcamStream.getTracks().forEach((t) => t.stop());
    state.webcamStream = null;
  }
  el.webcamVideo.srcObject = null;
});

el.btnSnapWebcam.addEventListener('click', () => {
  const video = el.webcamVideo;
  if (!video.videoWidth) return;
  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0);
  c.toBlob((blob) => {
    el.cameraDialog.close();
    if (blob) handleSelectedFile(blob);
  }, 'image/jpeg', 0.92);
});

el.btnRotateImg.addEventListener('click', async () => {
  const side = state.activeSide;
  const raw = state.rawCanvases[side];
  if (!raw) return;
  const rotated = rotateCanvas90(raw);
  state.rawCanvases[side] = rotated;
  const det = await detectDocumentCorners(rotated);
  state.corners[side] = det.corners;
  cornerEditor.setImage(rotated, det.corners);
});

el.btnResetCorners.addEventListener('click', () => {
  const side = state.activeSide;
  const raw = state.rawCanvases[side];
  if (!raw) return;
  const def = defaultInsetCorners(raw.width, raw.height, 0.06);
  state.corners[side] = def;
  cornerEditor.setImage(raw, def);
});

el.cornerTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    cornerEditor.selectCorner(Number(tab.dataset.corner));
  });
});

el.nudgeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    cornerEditor.nudgeSelected(Number(btn.dataset.dx), Number(btn.dataset.dy));
    state.corners[state.activeSide] = cornerEditor.getCorners();
  });
});

el.btnRetakeFromCrop.addEventListener('click', () => showScanSubView('capture'));
el.btnRetakeFromPreview.addEventListener('click', () => showScanSubView('capture'));

el.btnApplyCrop.addEventListener('click', () => {
  state.corners[state.activeSide] = cornerEditor.getCorners();
  renderCroppedSidePreview();
  showScanSubView('preview');
  announce('Cropped preview ready');
});

el.btnReadjustCorners.addEventListener('click', () => {
  showScanSubView('crop');
  cornerEditor.setImage(state.rawCanvases[state.activeSide], state.corners[state.activeSide]);
});

el.btnFilterOriginal.addEventListener('click', () => {
  state.enhance[state.activeSide] = false;
  renderCroppedSidePreview();
});

el.btnFilterEnhance.addEventListener('click', () => {
  state.enhance[state.activeSide] = true;
  renderCroppedSidePreview();
});

el.btnConfirmSide.addEventListener('click', () => {
  const side = state.activeSide;
  state.confirmedSides[side] = state.croppedBase[side];
  renderSidePills();

  const needed = requiredSides();
  const missingSide = needed.find((s) => !state.confirmedSides[s]);
  if (missingSide) {
    openCaptureForSide(missingSide);
  } else {
    openStep3();
  }
});

document.querySelectorAll('input[name="sizeMode"]').forEach((r) => {
  r.addEventListener('change', (e) => {
    state.sizeMode = e.target.value;
    openStep3();
  });
});

document.querySelectorAll('input[name="photoLayout"]').forEach((r) => {
  r.addEventListener('change', (e) => {
    state.photoLayout = e.target.value;
    openStep3();
  });
});

document.querySelectorAll('input[name="copies"]').forEach((r) => {
  r.addEventListener('change', (e) => {
    state.copies = Number(e.target.value);
    updatePriceUi();
  });
});

document.querySelectorAll('input[name="colorMode"]').forEach((r) => {
  r.addEventListener('change', (e) => {
    state.colorMode = e.target.value;
    openStep3();
  });
});

el.btnPayPrint.addEventListener('click', async () => {
  el.uploadError.hidden = true;
  el.btnPayPrint.disabled = true;
  const origLabel = el.btnPayPrint.textContent;
  el.btnPayPrint.textContent = 'PDF ban raha hai / Uploading...';

  try {
    let uploadBlob;
    let filename;
    if (state.directPdfFile) {
      uploadBlob = state.directPdfFile;
      filename = 'document.pdf';
    } else {
      uploadBlob = await buildA4PdfBlob(state.confirmedSides, {
        docType: state.docType,
        sizeMode: state.sizeMode,
        photoLayout: state.photoLayout,
        colorMode: state.colorMode
      });
      filename = 'print-a4.pdf';
    }

    const formData = new FormData();
    formData.append('file', uploadBlob, filename);
    formData.append('docType', state.docType);
    formData.append('copies', String(state.copies));
    formData.append('colorMode', state.colorMode);
    formData.append('sizeMode', state.sizeMode);

    const orderRes = await fetch('/api/orders', { method: 'POST', body: formData });
    const orderData = await orderRes.json();
    if (!orderRes.ok) {
      throw new Error(orderData.error || 'Order create karne mein error');
    }

    state.orderId = orderData.orderId;

    const payRes = await fetch(`/api/orders/${encodeURIComponent(orderData.orderId)}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const payData = await payRes.json();
    if (!payRes.ok) {
      throw new Error(payData.error || 'Payment initialize karne mein error');
    }

    el.orderIdDisplay.textContent = orderData.orderId;
    el.payAmountDisplay.textContent = `₹${Number(payData.amount || orderData.amount).toFixed(2)}`;

    el.upiQrContainer.innerHTML = '';
    if (payData.qrDataUrl) {
      const img = document.createElement('img');
      img.src = payData.qrDataUrl;
      img.alt = 'UPI QR Code';
      el.upiQrContainer.appendChild(img);
    }

    el.upiQrBox.hidden = !payData.qrDataUrl;

    if (payData.upiUri) {
      el.btnUpiIntent.href = payData.upiUri;
      el.btnUpiIntent.hidden = false;
    } else {
      el.btnUpiIntent.hidden = true;
    }

    if (payData.checkoutUrl) {
      el.btnYoupiCheckout.href = payData.checkoutUrl;
      el.btnYoupiCheckout.hidden = false;
    } else {
      el.btnYoupiCheckout.hidden = true;
    }

    el.mockPayPanel.hidden = payData.mode !== 'mock';
    el.terminalMessage.hidden = true;
    el.btnNewPrint.hidden = true;
    el.paymentPanel.hidden = false;
    el.liveStatusPanel.hidden = true;

    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('orderId', orderData.orderId);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {}

    goToStep(4);
    startStatusPolling(orderData.orderId);
  } catch (err) {
    el.uploadError.hidden = false;
    el.uploadError.textContent = err.message;
  } finally {
    el.btnPayPrint.disabled = false;
    el.btnPayPrint.textContent = origLabel;
  }
});

el.btnMockPay.addEventListener('click', async () => {
  if (!state.orderId) return;
  el.btnMockPay.disabled = true;
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(state.orderId)}/mock-pay`, {
      method: 'POST'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Mock pay failed');
    updateTimelineUI({ status: 'paid' });
  } catch (err) {
    alert(err.message);
  } finally {
    el.btnMockPay.disabled = false;
  }
});

el.btnNewPrint.addEventListener('click', () => {
  stopStatusPolling();
  state.orderId = null;
  state.rawCanvases = { front: null, back: null };
  state.corners = { front: null, back: null };
  state.croppedBase = { front: null, back: null };
  state.confirmedSides = { front: null, back: null };
  state.directPdfFile = null;
  state.directPdfPages = 1;
  try {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('orderId');
    window.history.replaceState({}, '', cleanUrl.toString());
  } catch {}
  goToStep(1);
});

async function resumeOrderFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const existingOrderId = params.get('orderId');
  if (!existingOrderId) return;

  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(existingOrderId)}/status`);
    if (!res.ok) return;
    const data = await res.json();
    state.orderId = data.orderId;
    el.orderIdDisplay.textContent = data.orderId;
    el.payAmountDisplay.textContent = `₹${Number(data.amount).toFixed(2)}`;
    el.mockPayPanel.hidden = true;
    goToStep(4);
    updateTimelineUI(data);
    if (!['deleted', 'expired', 'failed'].includes(data.status)) {
      startStatusPolling(data.orderId);
    }
  } catch {}
}

// Expose helpers for browser verification tests without polluting UI
window.__cafePrintTest = {
  getState: () => ({
    step: state.step,
    docType: state.docType,
    hasFront: Boolean(state.confirmedSides.front),
    hasBack: Boolean(state.confirmedSides.back),
    copies: state.copies,
    colorMode: state.colorMode,
    sizeMode: state.sizeMode
  })
};

fetchConfig();
resumeOrderFromQuery();
