/* Local QR decoding; jsQR 1.4.0 is vendored with its license in assets/vendor. */
(() => {
  'use strict';
  function canScan() {
    return typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      (typeof window.BarcodeDetector === 'function' || typeof window.jsQR === 'function');
  }
  function createDetector() {
    let native = null, canvas = null, context = null;
    try { if (typeof window.BarcodeDetector === 'function') native = new window.BarcodeDetector({formats:['qr_code']}); } catch {}
    return {
      async detect(video) {
        if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return [];
        if (native) {
          try { return await native.detect(video); } catch { native = null; }
        }
        if (typeof window.jsQR !== 'function') throw new Error('QR decoder unavailable');
        if (!canvas) {
          canvas = document.createElement('canvas');
          context = canvas.getContext('2d', {willReadFrequently:true});
          if (!context) throw new Error('Camera frame unavailable');
        }
        const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(1, Math.round(video.videoWidth * scale));
        const height = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        context.drawImage(video, 0, 0, width, height);
        const frame = context.getImageData(0, 0, width, height);
        const code = window.jsQR(frame.data, width, height, {inversionAttempts:'attemptBoth'});
        return code?.data ? [{rawValue:code.data}] : [];
      }
    };
  }
  window.BizHuntQRScanner = Object.freeze({canScan, createDetector});
})();
