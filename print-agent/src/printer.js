import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function buildSumatraArgs({ pdfPath, printerName, copies = 1, colorMode = 'bw' }) {
  const args = [];
  const cleanPrinter = String(printerName || '').trim();
  if (cleanPrinter && cleanPrinter.toLowerCase() !== 'default') {
    args.push('-print-to', cleanPrinter);
  } else {
    args.push('-print-to-default');
  }

  const safeCopies = Math.max(1, Math.min(50, Number.parseInt(copies, 10) || 1));
  const colorSetting = colorMode === 'color' ? 'color' : 'monochrome';
  args.push('-print-settings', `${safeCopies}x,${colorSetting},fit`);
  args.push('-silent');
  args.push('-exit-when-done');
  args.push(pdfPath);
  return args;
}

export async function printPdfWithSumatra({ pdfPath, config, execFileImpl = execFileAsync }) {
  const args = buildSumatraArgs({
    pdfPath,
    printerName: config.printerName,
    copies: config.copies,
    colorMode: config.colorMode
  });

  if (config.mockPrint) {
    return { mocked: true, args };
  }

  if (!fs.existsSync(config.sumatraPath)) {
    throw new Error(`SumatraPDF.exe not found at '${config.sumatraPath}'`);
  }

  await execFileImpl(config.sumatraPath, args, {
    timeout: 60000,
    windowsHide: true
  });

  return { mocked: false, args };
}
