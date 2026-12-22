import { describe, expect, it } from 'vitest';
import { buildDrfPrintHtml } from './drf-print-template';

describe('buildDrfPrintHtml', () => {
  it('renders QAO-00-008 official layout and populates applicant fields', () => {
    const html = buildDrfPrintHtml({
      documentNo: 'QAO-01-012',
      documentTitle: 'Client Satisfaction Survey Form',
      documentType: 'revision',
      revisionNo: '02',
      revisionScope: 'partial',
      numberOfPages: '3',
      unitOffice: 'Vice President for Academic Affairs',
      preparedBy: 'Juan Dela Cruz',
      approvedByUnitHead: 'Dr. Maria Santos',
      purpose: 'Updated rating scale and footer code.',
    });

    expect(html).toContain('Romblon State University');
    expect(html).toContain('DOCUMENT REVIEW REQUEST AND REGISTRATION FORM');
    expect(html).toContain('QAO-00-008');
    expect(html).toContain('Creation Date: 2021-02-14');
    expect(html).toContain('Revision Date: 2022-06-15');
    expect(html).toContain('DRRR No.:');
    expect(html).toContain('QAO-01-012');
    expect(html).toContain('Client Satisfaction Survey Form');
    expect(html).toContain('02');
    expect(html).toContain('Vice President for Academic Affairs');
    expect(html).toContain('Juan Dela Cruz');
    expect(html).toContain('Dr. Maria Santos');
    expect(html).toContain('Updated rating scale and footer code.');
    expect(html).toContain('UDIMO Checking Status');
    expect(html).toContain('OTP Approval');
    expect(html.match(/class="review-unit-cell"/g)?.length).toBe(10);
  });

  it('escapes HTML special characters in user-provided values', () => {
    const html = buildDrfPrintHtml({
      documentNo: '<script>alert(1)</script>',
      documentTitle: 'Test "Form" & More',
      documentType: 'new',
      numberOfPages: '1',
      unitOffice: 'QAO',
      preparedBy: 'Jane',
      approvedByUnitHead: '',
      purpose: 'Line 1\nLine 2',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Test &quot;Form&quot; &amp; More');
    expect(html).toContain('Line 1<br />Line 2');
  });
});
