import type { DrfDetails } from '@/lib/types';

function escapeHtml(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderRadio(checked: boolean): string {
  return `<span class="radio${checked ? ' checked' : ''}" aria-hidden="true">${checked ? '●' : ''}</span>`;
}

/**
 * Generates a print-ready HTML document matching the official
 * RSU Document Review Request and Registration Form (QAO-00-008).
 */
export function buildDrfPrintHtml(drf: DrfDetails): string {
  const isNew = drf.documentType === 'new';
  const isRevision = drf.documentType === 'revision';
  const isComplete = isRevision && drf.revisionScope === 'complete';
  const isPartial = isRevision && drf.revisionScope === 'partial';

  const documentNo = escapeHtml(drf.documentNo);
  const documentTitle = escapeHtml(drf.documentTitle);
  const dateReceived = escapeHtml(drf.dateReceived);
  const executionDate = escapeHtml(drf.executionDate);
  const revisionNo = escapeHtml(drf.revisionNo);
  const numberOfPages = escapeHtml(drf.numberOfPages);
  const unitOffice = escapeHtml(drf.unitOffice);
  const preparedBy = escapeHtml(drf.preparedBy);
  const approvedByUnitHead = escapeHtml(drf.approvedByUnitHead);
  const purpose = escapeHtml(drf.purpose).replace(/\n/g, '<br />');
  const drrrNo = escapeHtml(drf.drrrNo);

  const reviewRows = Array.from({ length: 10 })
    .map(
      () => `
      <tr>
        <td class="review-unit-cell">&nbsp;</td>
        <td class="review-comment-cell">&nbsp;</td>
        <td class="review-sign-cell">&nbsp;</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>QAO-00-008 - Document Review Request and Registration Form</title>
  <style>
    @page {
      size: letter portrait;
      margin: 0.35in;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, Helvetica, sans-serif;
      color: #000;
      background: #fff;
      font-size: 11px;
      line-height: 1.25;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 7.8in;
      margin: 0 auto;
    }
    .outer-box {
      border: 2px solid #000;
      width: 100%;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    th, td {
      border: 1px solid #000;
      padding: 4px 6px;
      vertical-align: top;
      word-wrap: break-word;
    }
    .header-block {
      text-align: center;
      padding: 8px 12px 10px;
      border-bottom: 1.5px solid #000;
    }
    .univ-name {
      font-size: 15px;
      font-weight: 700;
      margin: 0;
    }
    .univ-addr {
      font-size: 10px;
      font-weight: 700;
      margin: 2px 0 12px;
    }
    .form-title {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.3px;
      margin: 0;
    }
    .label {
      font-size: 10px;
      font-weight: 700;
      text-align: center;
      padding: 3px 4px;
    }
    .label-left {
      font-size: 10px;
      font-weight: 700;
      text-align: left;
    }
    .value {
      font-size: 11px;
      min-height: 22px;
    }
    .value-center {
      text-align: center;
      vertical-align: middle;
      font-size: 11px;
    }
    .meta-top td {
      border-top: none;
    }
    .doc-no-col { width: 26%; }
    .doc-title-col { width: 52%; }
    .date-col { width: 22%; }
    .type-row td {
      border-top: 1.5px solid #000;
    }
    .type-left {
      width: 53%;
      padding: 6px 8px;
    }
    .type-right {
      width: 47%;
      padding: 0;
    }
    .radio-line {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 4px 0 6px 10px;
      font-size: 10.5px;
    }
    .radio {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      border: 1.2px solid #000;
      border-radius: 50%;
      font-size: 9px;
      line-height: 1;
      flex-shrink: 0;
    }
    .radio.checked {
      font-weight: 700;
    }
    .rev-inline {
      display: inline-block;
      min-width: 46px;
      border-bottom: 1px solid #000;
      text-align: center;
      font-weight: 700;
      padding: 0 3px;
    }
    .rev-scope {
      margin-left: 195px;
      margin-top: -4px;
      margin-bottom: 6px;
    }
    .pages-line {
      margin-top: 10px;
      display: flex;
      align-items: flex-end;
      gap: 10px;
      font-size: 10.5px;
    }
    .pages-blank {
      display: inline-block;
      width: 130px;
      border-bottom: 1px solid #000;
      text-align: center;
      font-weight: 700;
      min-height: 15px;
    }
    .dept-grid {
      border-collapse: collapse;
      width: 100%;
    }
    .dept-grid td {
      border: 1px solid #000;
      padding: 3px 5px;
    }
    .dept-grid tr:first-child td {
      border-top: none;
    }
    .dept-grid td:first-child {
      border-left: none;
    }
    .dept-grid td:last-child {
      border-right: none;
    }
    .dept-header {
      text-align: center;
      font-weight: 700;
      font-size: 10.5px;
      padding: 3px 4px;
    }
    .dept-cell {
      height: 44px;
      text-align: center;
      vertical-align: middle;
      font-size: 10px;
    }
    .dept-approved-cell {
      height: 44px;
      text-align: center;
      vertical-align: bottom;
      font-size: 9.5px;
      padding-bottom: 3px;
    }
    .dept-approved-name {
      display: block;
      font-size: 10px;
      font-weight: 700;
      margin-bottom: 6px;
    }
    .purpose-box {
      border-top: 1px solid #000;
      padding: 4px 6px;
      min-height: 48px;
      font-size: 10.5px;
    }
    .initial-review-table td {
      border-top: 1.5px solid #000;
    }
    .ir-title {
      width: 8.5%;
      text-align: center;
      vertical-align: middle;
      font-weight: 700;
      font-size: 10px;
    }
    .ir-remarks {
      width: 75.5%;
      height: 52px;
      font-size: 10px;
    }
    .ir-sign-wrap {
      width: 16%;
      padding: 0;
    }
    .ir-sign-head {
      border-bottom: 1px solid #000;
      text-align: center;
      font-size: 9px;
      padding: 3px 2px;
    }
    .ir-sign-box {
      height: 36px;
    }
    .review-section-title {
      border-top: 1.5px solid #000;
      border-bottom: 1px solid #000;
      text-align: center;
      font-weight: 700;
      font-size: 10.5px;
      padding: 3px 4px;
    }
    .review-unit-cell {
      width: 26%;
      height: 36px;
    }
    .review-comment-cell {
      width: 58%;
      height: 36px;
    }
    .review-sign-cell {
      width: 16%;
      height: 36px;
    }
    .approved-dept-row {
      border-top: 1.5px solid #000;
      min-height: 46px;
      text-align: center;
      padding: 4px 8px 6px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .approved-dept-value {
      margin-top: 12px;
      font-size: 11px;
      font-weight: 400;
    }
    .udimo-header {
      border-top: 1.5px solid #000;
      text-align: center;
      font-weight: 700;
      font-size: 10.5px;
      padding: 3px 4px;
    }
    .udimo-status-label {
      width: 26%;
      text-align: center;
      vertical-align: middle;
      font-weight: 700;
      font-size: 10.5px;
    }
    .udimo-col {
      width: 24.66%;
    }
    .udimo-box {
      height: 38px;
    }
    .footer-meta {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding: 4px 2px 0;
      font-size: 10px;
      line-height: 1.3;
    }
    .drrr-blank {
      display: inline-block;
      min-width: 115px;
      border-bottom: 1px solid #000;
      text-align: center;
      font-weight: 700;
      padding: 0 4px;
    }
    .print-toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 12px;
      padding: 8px 0;
    }
    .print-toolbar button {
      padding: 7px 16px;
      font-size: 12px;
      font-weight: 700;
      border-radius: 6px;
      border: 1px solid #1e293b;
      background: #0f172a;
      color: #fff;
      cursor: pointer;
    }
    .print-toolbar button.secondary {
      background: #fff;
      color: #0f172a;
    }
    @media print {
      .print-toolbar {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="print-toolbar">
      <button type="button" class="secondary" onclick="window.close()">Close</button>
      <button type="button" onclick="window.print()">Print QAO-00-008</button>
    </div>

    <div class="outer-box">
      <div class="header-block">
        <p class="univ-name">Romblon State University</p>
        <p class="univ-addr">Odiongan, Romblon</p>
        <p class="form-title">DOCUMENT REVIEW REQUEST AND REGISTRATION FORM</p>
      </div>

      <table class="meta-top">
        <tr>
          <th class="label doc-no-col">Document No.</th>
          <th class="label doc-title-col">Document Title</th>
          <th class="label date-col">Date Received</th>
        </tr>
        <tr>
          <td class="value-center" rowspan="3">${documentNo || '&nbsp;'}</td>
          <td class="value-center" rowspan="3">${documentTitle || '&nbsp;'}</td>
          <td class="value-center" style="height: 22px;">${dateReceived || '&nbsp;'}</td>
        </tr>
        <tr>
          <th class="label">Execution Date</th>
        </tr>
        <tr>
          <td class="value-center" style="height: 22px;">${executionDate || '&nbsp;'}</td>
        </tr>
      </table>

      <table class="type-row">
        <tr>
          <td class="type-left">
            <div class="label-left" style="margin-bottom: 6px;">Type of Document:</div>
            <div class="radio-line">${renderRadio(isNew)} <span>New</span></div>
            <div class="radio-line">
              ${renderRadio(isRevision)}
              <span>Revision (Rev. No.: <span class="rev-inline">${isRevision ? revisionNo || '&nbsp;' : '&nbsp;'}</span>)</span>
            </div>
            <div class="rev-scope">
              <div class="radio-line" style="margin: 2px 0;">${renderRadio(isComplete)} <span>Complete</span></div>
              <div class="radio-line" style="margin: 2px 0;">${renderRadio(isPartial)} <span>Partial</span></div>
            </div>
            <div class="pages-line">
              <span>Number of Pages:</span>
              <span class="pages-blank">${numberOfPages || '&nbsp;'}</span>
            </div>
          </td>
          <td class="type-right">
            <div class="dept-header">Originating Department</div>
            <table class="dept-grid">
              <tr>
                <td class="label" style="width: 30%; font-weight: 400;">Unit / Office</td>
                <td class="label" style="width: 32%; font-weight: 400;">Prepared by:</td>
                <td class="label" style="width: 38%; font-weight: 400;">Approved by:</td>
              </tr>
              <tr>
                <td class="dept-cell">${unitOffice || '&nbsp;'}</td>
                <td class="dept-cell">${preparedBy || '&nbsp;'}</td>
                <td class="dept-approved-cell">
                  ${approvedByUnitHead ? `<span class="dept-approved-name">${approvedByUnitHead}</span>` : ''}
                  <span>Unit Head</span>
                </td>
              </tr>
            </table>
            <div class="purpose-box">
              <strong>Purpose:</strong>
              <div style="margin-top: 3px;">${purpose || '&nbsp;'}</div>
            </div>
          </td>
        </tr>
      </table>

      <table class="initial-review-table">
        <tr>
          <td class="ir-title">Initial<br />Review</td>
          <td class="ir-remarks">Quality Assurance Remarks:</td>
          <td class="ir-sign-wrap">
            <div class="ir-sign-head">Signature</div>
            <div class="ir-sign-box">&nbsp;</div>
          </td>
        </tr>
      </table>

      <div class="review-section-title">Reviewing Unit / Office</div>
      <table>
        <thead>
          <tr>
            <th class="label" style="width: 26%;">Unit / Office / Committee</th>
            <th class="label" style="width: 58%;">Comments/ Suggestions</th>
            <th class="label" style="width: 16%;">Signature</th>
          </tr>
        </thead>
        <tbody>
          ${reviewRows}
        </tbody>
      </table>

      <div class="approved-dept-row">
        <div>Approved by Originating Department :</div>
        <div class="approved-dept-value">${approvedByUnitHead ? `${approvedByUnitHead}` : '&nbsp;'}</div>
      </div>

      <div class="udimo-header">DOCUMENT REGISTRATION APPROVAL</div>
      <table>
        <tr>
          <td class="udimo-status-label" rowspan="2">UDIMO Checking Status</td>
          <th class="label udimo-col">UDIMO Received</th>
          <th class="label udimo-col">UDIMO Remarks</th>
          <th class="label udimo-col">OTP Approval</th>
        </tr>
        <tr>
          <td class="udimo-box">&nbsp;</td>
          <td class="udimo-box">&nbsp;</td>
          <td class="udimo-box">&nbsp;</td>
        </tr>
      </table>
    </div>

    <div class="footer-meta">
      <div>
        <div><strong>QAO-00-008</strong></div>
        <div>Creation Date: 2021-02-14</div>
        <div>Revision Date: 2022-06-15</div>
      </div>
      <div>
        <strong>DRRR No.:</strong> <span class="drrr-blank">${drrrNo || '&nbsp;'}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Opens the print preview window for the official QAO-00-008 form.
 * Returns false if the browser blocked the popup window.
 */
export function printDrfForm(drf: DrfDetails): boolean {
  if (typeof window === 'undefined') return false;
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(buildDrfPrintHtml(drf));
  printWindow.document.close();
  printWindow.focus();
  return true;
}
