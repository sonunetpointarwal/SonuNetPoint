import {
  loadImageToCanvas,
  rotateCanvas90,
  detectDocumentCorners,
  defaultInsetCorners,
  warpPerspectiveCrop,
  CornerEditor
} from '/print/cropper.js';
import { getPaperSpec, renderA4Preview, buildA4PdfBlob } from '/print/pdfBuilder.js';

const PHOTO_LAYOUT_LABELS = {
  '4r_6': '4R (102×152 mm) • 6 Pics',
  '4r_12': '4R (102×152 mm) • 12 Pics',
  '4r_full': '4R Full (102×152 mm)',
  'full_a4': 'A4 Full (210×297 mm)'
};

const DOC_LABELS = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  dl: 'Driving Licence',
  voter_id: 'Voter ID',
  single_page: 'PDF & Single Image Page',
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
  photoLayout: '4r_6',
  copies: 1,
  colorMode: 'bw',
  pricing: {
    bwPriceInr: 10,
    colorPriceInr: 15,
    photoPricesInr: { '4r_6': 30, '4r_12': 50, '4r_full': 50, 'full_a4': 120 },
    cafeName: 'Sonu Net Point',
    contactAddress: 'Kinjer, Arwal, Bihar',
    contactPhone: '9801854128',
    contactEmail: 'sonunetpointarwal@gmail.com',
    paymentMode: 'razorpay',
    razorpayEnabled: false
  },
  orderId: null,
  orderMeta: null,
  razorpayOrder: null,
  paidBlobUrl: null,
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
  step3Heading: document.getElementById('step-3-heading'),
  step3Sub: document.getElementById('step-3-sub'),
  a4Sheet: document.getElementById('a4-sheet'),
  a4PreviewCanvas: document.getElementById('a4-preview-canvas'),
  pdfDirectCard: document.getElementById('pdf-direct-card'),
  pdfDirectName: document.getElementById('pdf-direct-name'),
  pdfDirectMeta: document.getElementById('pdf-direct-meta'),
  cardSizeFieldset: document.getElementById('card-size-fieldset'),
  photoLayoutFieldset: document.getElementById('photo-layout-fieldset'),
  colorModeFieldset: document.getElementById('color-mode-fieldset'),
  photoColorLockNote: document.getElementById('photo-color-lock-note'),
  rateBwLabel: document.getElementById('rate-bw-label'),
  rateColorLabel: document.getElementById('rate-color-label'),
  ratePhotoLabel: document.getElementById('rate-photo-label'),
  rate4r6Label: document.getElementById('rate-4r-6-label'),
  rate4r12Label: document.getElementById('rate-4r-12-label'),
  rate4rFullLabel: document.getElementById('rate-4r-full-label'),
  rateA4FullLabel: document.getElementById('rate-a4-full-label'),
  copyPlusSlot: document.getElementById('copy-plus-slot'),
  copyCustomVal: document.getElementById('copy-custom-val'),
  btnCopyMinus: document.getElementById('btn-copy-minus'),
  btnCopyPlus: document.getElementById('btn-copy-plus'),
  priceBreakdown: document.getElementById('price-breakdown'),
  priceTotal: document.getElementById('price-total'),
  uploadError: document.getElementById('upload-error'),
  btnPayPrint: document.getElementById('btn-pay-print'),
  orderIdDisplay: document.getElementById('order-id-display'),
  paymentPanel: document.getElementById('payment-panel'),
  payAmountDisplay: document.getElementById('pay-amount-display'),
  btnRazorpayOpen: document.getElementById('btn-razorpay-open'),
  waitingNote: document.getElementById('waiting-note'),
  printableDocPanel: document.getElementById('printable-doc-panel'),
  printableDocPages: document.getElementById('printable-doc-pages'),
  btnPrintDocument: document.getElementById('btn-print-document'),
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
    ? '💡 Saaf roshni mein photo click karein ya gallery se Image / PDF chunein.'
    : '💡 Saaf roshni mein seedhi jagah rakh kar photo khinchein ya gallery se chunein.';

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
  const isPhoto = state.docType === 'photo';
  const effectiveColor = isPhoto ? 'color' : state.colorMode;
  const photoPrices = state.pricing.photoPricesInr || { '4r_6': 30, '4r_12': 50, '4r_full': 50, 'full_a4': 120 };
  const photoRate = Number(photoPrices[state.photoLayout] ?? 30);
  const rate = isPhoto
    ? photoRate
    : (effectiveColor === 'color' ? state.pricing.colorPriceInr : state.pricing.bwPriceInr);
  const pages = state.directPdfFile ? state.directPdfPages : 1;
  const total = rate * state.copies * pages;

  el.rateBwLabel.textContent = `₹${state.pricing.bwPriceInr}`;
  el.rateColorLabel.textContent = `₹${state.pricing.colorPriceInr}`;
  if (el.rate4r6Label) el.rate4r6Label.textContent = `₹${photoPrices['4r_6'] ?? 30}`;
  if (el.rate4r12Label) el.rate4r12Label.textContent = `₹${photoPrices['4r_12'] ?? 50}`;
  if (el.rate4rFullLabel) el.rate4rFullLabel.textContent = `₹${photoPrices['4r_full'] ?? 50}`;
  if (el.rateA4FullLabel) el.rateA4FullLabel.textContent = `₹${photoPrices.full_a4 ?? 120}`;

  if (el.ratePhotoLabel) {
    const presetText = PHOTO_LAYOUT_LABELS[state.photoLayout] || '4R (102×152 mm)';
    el.ratePhotoLabel.textContent = `${presetText} — ₹${photoRate} / sheet`;
  }
  const modeLabel = isPhoto ? `${PHOTO_LAYOUT_LABELS[state.photoLayout] || 'Colour Photo'}` : (effectiveColor === 'color' ? 'Colour' : 'B/W');
  const copyWord = state.copies === 1 ? 'copy' : 'copies';
  const pageText = pages > 1 ? `${pages} pages × ` : '';
  el.priceBreakdown.textContent = `${pageText}${state.copies} ${copyWord} × ₹${rate} (${modeLabel})`;
  el.priceTotal.textContent = `₹${total}`;
  el.btnPayPrint.textContent = `💳 Pay & Print — ₹${total}`;
}

function openStep3() {
  goToStep(3);
  const isCard = ['aadhaar', 'pan', 'dl', 'voter_id'].includes(state.docType);
  const isPhoto = state.docType === 'photo';
  const isPdf = Boolean(state.directPdfFile);

  if (isPhoto) {
    state.colorMode = 'color';
  }
  const effectiveColor = isPhoto ? 'color' : state.colorMode;
  const paper = getPaperSpec(state.docType, state.photoLayout);
  const is4R = !isPdf && paper.key === '4R';

  el.cardSizeFieldset.hidden = !isCard || isPdf;
  el.photoLayoutFieldset.hidden = !isPhoto || isPdf;
  if (el.colorModeFieldset) el.colorModeFieldset.hidden = isPhoto;
  if (el.photoColorLockNote) el.photoColorLockNote.hidden = !isPhoto;
  el.a4Sheet.hidden = isPdf;
  el.a4Sheet.classList.toggle('is-4r-sheet', is4R);
  el.pdfDirectCard.hidden = !isPdf;

  if (el.step3Heading && el.step3Sub) {
    if (is4R) {
      el.step3Heading.textContent = 'Final 4R Paper (102 × 152 mm) Preview';
      el.step3Sub.textContent = 'Check karein — 4R (4 × 6 inch) photo paper par bilkul aisa colour print niklega';
    } else {
      el.step3Heading.textContent = 'Final A4 Preview & Print Settings';
      el.step3Sub.textContent = 'Check karein — A4 white paper par bilkul aisa print niklega';
    }
  }

  if (isPdf) {
    el.pdfDirectName.textContent = state.directPdfFile.name;
    el.pdfDirectMeta.textContent = `${state.directPdfPages} page(s) • ${(state.directPdfFile.size / 1024).toFixed(1)} KB • Ready to print`;
  } else {
    renderA4Preview(el.a4PreviewCanvas, state.confirmedSides, {
      docType: state.docType,
      sizeMode: state.sizeMode,
      photoLayout: state.photoLayout,
      colorMode: effectiveColor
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
        bwPriceInr: Number(cfg.bwPriceInr) || 10,
        colorPriceInr: Number(cfg.colorPriceInr) || 15,
        photoPricesInr: cfg.photoPricesInr || { '4r_6': 30, '4r_12': 50, '4r_full': 50, 'full_a4': 120 },
        cafeName: cfg.cafeName || 'Sonu Net Point',
        contactAddress: cfg.contactAddress || 'Kinjer, Arwal, Bihar',
        contactPhone: cfg.contactPhone || '9801854128',
        contactEmail: cfg.contactEmail || 'sonunetpointarwal@gmail.com',
        paymentMode: cfg.paymentMode || 'razorpay',
        razorpayEnabled: Boolean(cfg.razorpayEnabled)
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

function clearUnlockedDocument() {
  if (state.paidBlobUrl) {
    URL.revokeObjectURL(state.paidBlobUrl);
    state.paidBlobUrl = null;
  }
  el.printableDocPages.innerHTML = '';
  el.printableDocPanel.hidden = true;
}

async function unlockPrintableDocument() {
  clearUnlockedDocument();

  if (state.directPdfFile) {
    const blobUrl = URL.createObjectURL(state.directPdfFile);
    state.paidBlobUrl = blobUrl;
    const frame = document.createElement('iframe');
    frame.id = 'printable-pdf-frame';
    frame.className = 'printable-pdf-frame';
    frame.title = 'Printable PDF Document';
    const loadPromise = new Promise((resolve) => {
      frame.addEventListener('load', () => resolve(), { once: true });
    });
    frame.src = blobUrl;
    el.printableDocPages.appendChild(frame);
    el.printableDocPanel.hidden = false;
    await Promise.race([loadPromise, new Promise((r) => setTimeout(r, 1200))]);
    return { kind: 'pdf', frame, blobUrl };
  }

  if (state.confirmedSides.front) {
    const paper = getPaperSpec(state.docType, state.photoLayout);
    const is4R = paper.key === '4R';
    const printCanvas = document.createElement('canvas');
    renderA4Preview(
      printCanvas,
      state.confirmedSides,
      {
        docType: state.docType,
        sizeMode: state.sizeMode,
        photoLayout: state.photoLayout,
        colorMode: state.docType === 'photo' ? 'color' : state.colorMode
      },
      is4R ? 1200 : 1654
    );

    let styleEl = document.getElementById('dynamic-print-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = is4R
      ? '@media print { @page { size: 102mm 152mm; margin: 0; } }'
      : '@media print { @page { size: A4 portrait; margin: 0; } }';

    const dataUrl = printCanvas.toDataURL('image/png');
    const copyCount = Math.max(1, Math.min(50, Number(state.copies) || 1));
    const imgs = [];
    for (let i = 0; i < copyCount; i++) {
      const img = document.createElement('img');
      img.className = is4R ? 'printable-4r-page' : 'printable-a4-page';
      img.src = dataUrl;
      img.alt = `Printable ${paper.key} Document Page ${i + 1}`;
      el.printableDocPages.appendChild(img);
      imgs.push(img);
    }
    el.printableDocPanel.hidden = false;
    await Promise.all(
      imgs.map((img) => (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()))
    );
    void el.printableDocPages.offsetHeight;
    return { kind: is4R ? '4r' : 'a4', imgs };
  }

  return { kind: 'none' };
}

function triggerOriginalDocumentPrint(docHandle) {
  if (docHandle && docHandle.kind === 'pdf' && docHandle.frame) {
    try {
      if (docHandle.frame.contentWindow && typeof docHandle.frame.contentWindow.print === 'function') {
        docHandle.frame.contentWindow.focus();
        docHandle.frame.contentWindow.print();
        return;
      }
    } catch {}
    if (docHandle.blobUrl) {
      window.open(docHandle.blobUrl, '_blank', 'noopener,noreferrer');
    }
    return;
  }

  if (typeof window.print === 'function') {
    window.print();
  }
}

async function openRazorpayCheckout(orderData) {
  let rzpOrder = state.razorpayOrder;
  if (!rzpOrder || rzpOrder.localOrderId !== orderData.orderId) {
    const createRes = await fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: orderData.orderId,
        amount: Number(orderData.amount)
      })
    });
    rzpOrder = await createRes.json();
    if (!createRes.ok) {
      throw new Error(rzpOrder.error || 'Razorpay order create karne mein error');
    }
    state.razorpayOrder = rzpOrder;
  }

  if (typeof window.Razorpay !== 'function') {
    throw new Error('Razorpay Checkout load nahi ho paya. Page refresh karke dobara try karein.');
  }

  const digits = String(state.pricing.contactPhone || '9801854128').replace(/\D/g, '');
  const prefillContact = digits.length === 10
    ? `+91${digits}`
    : (digits ? `+${digits}` : '+919801854128');
  const prefillEmail = state.pricing.contactEmail || 'sonunetpointarwal@gmail.com';
  const storeName = state.pricing.cafeName || 'Sonu Net Point';

  const rzp = new window.Razorpay({
    key: rzpOrder.key_id,
    amount: rzpOrder.amount,
    currency: 'INR',
    name: storeName,
    description: `Print Order ${orderData.orderId}`,
    order_id: rzpOrder.order_id,
    prefill: {
      name: storeName,
      contact: prefillContact,
      email: prefillEmail
    },
    readonly: {
      contact: true,
      email: true,
      name: true
    },
    config: {
      display: {
        blocks: {
          upi: {
            name: 'Pay via UPI App / QR Scan',
            instruments: [{ method: 'upi' }]
          }
        },
        sequence: ['block.upi'],
        preferences: {
          show_default_blocks: false
        }
      }
    },
    theme: {
      color: '#EB7B26'
    },
    handler: async function (response) {
      try {
        const verifyRes = await fetch('/api/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            orderId: orderData.orderId
          })
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData.verified) {
          throw new Error(verifyData.error || 'Payment verify karne mein error');
        }

        const docHandle = await unlockPrintableDocument();
        updateTimelineUI({ status: verifyData.status || 'paid' });
        startStatusPolling(orderData.orderId);
        announce('UPI payment verified. Printing your A4 document.');
        triggerOriginalDocumentPrint(docHandle);
      } catch (err) {
        if (el.waitingNote) {
          el.waitingNote.textContent = `⚠️ ${err.message || 'Payment verification failed.'}`;
        }
        el.uploadError.hidden = false;
        el.uploadError.textContent = err.message || 'Payment verification failed.';
        goToStep(4);
      }
    },
    modal: {
      ondismiss: () => {
        el.btnRazorpayOpen.hidden = false;
        if (el.waitingNote) {
          el.waitingNote.textContent = '💳 Payment complete karne ke liye upar Pay button par click karein.';
        }
        announce('Razorpay popup band ho gaya. Payment karne ke liye Pay button dabayein.');
      }
    }
  });

  rzp.on('payment.failed', (failEvent) => {
    const reason = failEvent?.error?.description || 'UPI payment fail ho gaya. Dobara try karein.';
    alert(reason);
  });

  goToStep(4);
  rzp.open();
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
    if (state.docType === 'photo') {
      state.colorMode = 'color';
      const colorRadio = document.querySelector('input[name="colorMode"][value="color"]');
      if (colorRadio) colorRadio.checked = true;
    } else {
      const checkedColor = document.querySelector('input[name="colorMode"]:checked');
      state.colorMode = checkedColor ? checkedColor.value : 'bw';
    }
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

function syncCopiesUi() {
  const copies = Math.max(1, Math.min(50, Number(state.copies) || 1));
  state.copies = copies;
  const isCustom = copies >= 5;
  document.querySelectorAll('input[name="copies"]').forEach((r) => {
    r.checked = !isCustom && Number(r.value) === copies;
  });
  if (el.copyPlusSlot) {
    el.copyPlusSlot.classList.toggle('active', isCustom);
  }
  if (el.btnCopyMinus) {
    el.btnCopyMinus.hidden = !isCustom;
  }
  if (el.copyCustomVal) {
    el.copyCustomVal.hidden = !isCustom;
    el.copyCustomVal.textContent = String(copies);
  }
  if (el.btnCopyPlus) {
    el.btnCopyPlus.disabled = copies >= 50;
  }
  updatePriceUi();
}

document.querySelectorAll('input[name="copies"]').forEach((r) => {
  r.addEventListener('change', (e) => {
    state.copies = Number(e.target.value);
    syncCopiesUi();
  });
});

if (el.btnCopyPlus) {
  el.btnCopyPlus.addEventListener('click', () => {
    state.copies = state.copies < 5 ? 5 : Math.min(50, state.copies + 1);
    syncCopiesUi();
  });
}

if (el.btnCopyMinus) {
  el.btnCopyMinus.addEventListener('click', () => {
    state.copies = Math.max(1, state.copies - 1);
    syncCopiesUi();
  });
}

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
    const effectiveColor = state.docType === 'photo' ? 'color' : state.colorMode;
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
        colorMode: effectiveColor
      });
      filename = 'print-a4.pdf';
    }

    const formData = new FormData();
    formData.append('file', uploadBlob, filename);
    formData.append('docType', state.docType);
    formData.append('copies', String(state.copies));
    formData.append('colorMode', effectiveColor);
    formData.append('sizeMode', state.sizeMode);
    if (state.docType === 'photo') {
      formData.append('photoLayout', state.photoLayout);
    }

    const orderRes = await fetch('/api/orders', { method: 'POST', body: formData });
    const orderData = await orderRes.json();
    if (!orderRes.ok) {
      throw new Error(orderData.error || 'Order create karne mein error');
    }

    state.orderId = orderData.orderId;
    state.orderMeta = orderData;
    state.razorpayOrder = null;

    el.orderIdDisplay.textContent = orderData.orderId;
    el.payAmountDisplay.textContent = `₹${Number(orderData.amount).toFixed(2)}`;
    el.btnRazorpayOpen.textContent = `💳 Pay ₹${Number(orderData.amount).toFixed(0)} via Razorpay UPI / QR`;
    el.btnRazorpayOpen.hidden = false;
    clearUnlockedDocument();
    el.terminalMessage.hidden = true;
    el.btnNewPrint.hidden = true;
    el.paymentPanel.hidden = false;
    el.liveStatusPanel.hidden = true;

    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('orderId', orderData.orderId);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {}

    if (el.waitingNote) {
      el.waitingNote.textContent = '💳 Razorpay UPI App ya QR Scan se payment complete karein.';
    }

    await openRazorpayCheckout(orderData);
  } catch (err) {
    el.uploadError.hidden = false;
    el.uploadError.textContent = err.message;
  } finally {
    el.btnPayPrint.disabled = false;
    el.btnPayPrint.textContent = origLabel;
  }
});

el.btnRazorpayOpen.addEventListener('click', async () => {
  if (!state.orderId) return;
  const orderData = state.orderMeta || {
    orderId: state.orderId,
    amount: state.colorMode === 'color' ? state.pricing.colorPriceInr : state.pricing.bwPriceInr,
    docType: state.docType,
    copies: state.copies,
    colorMode: state.colorMode
  };
  el.btnRazorpayOpen.disabled = true;
  try {
    await openRazorpayCheckout(orderData);
  } catch (err) {
    alert(err.message || 'Razorpay Checkout open karne mein error');
  } finally {
    el.btnRazorpayOpen.disabled = false;
  }
});

el.btnPrintDocument.addEventListener('click', () => {
  const frame = document.getElementById('printable-pdf-frame');
  if (frame || state.paidBlobUrl) {
    triggerOriginalDocumentPrint({ kind: 'pdf', frame, blobUrl: state.paidBlobUrl });
    return;
  }
  triggerOriginalDocumentPrint({ kind: 'a4' });
});

el.btnNewPrint.addEventListener('click', () => {
  stopStatusPolling();
  state.orderId = null;
  state.orderMeta = null;
  state.razorpayOrder = null;
  clearUnlockedDocument();
  state.rawCanvases = { front: null, back: null };
  state.corners = { front: null, back: null };
  state.croppedBase = { front: null, back: null };
  state.confirmedSides = { front: null, back: null };
  state.directPdfFile = null;
  state.directPdfPages = 1;
  state.copies = 1;
  syncCopiesUi();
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
    state.orderMeta = data;
    el.orderIdDisplay.textContent = data.orderId;
    el.payAmountDisplay.textContent = `₹${Number(data.amount).toFixed(2)}`;
    el.btnRazorpayOpen.textContent = `💳 Pay ₹${Number(data.amount).toFixed(0)} via Razorpay UPI / QR`;
    el.btnRazorpayOpen.hidden = data.status !== 'unpaid';
    clearUnlockedDocument();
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

fetchConfig().then(() => resumeOrderFromQuery());
