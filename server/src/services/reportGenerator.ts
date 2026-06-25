import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { prisma } from '../config/db.js';

interface ReportStats {
  name: string;
  email: string;
  level: number;
  xp: number;
  period: string;
  averageCompletion: number;
  xpGained: number;
  strongestCategory: string;
  completionRateByCategory: { category: string; completionRate: number }[];
  improvementSuggestions: string;
  goalsSummary: { name: string; category: string; rate: number; unit: string }[];
}

export const generatePdfReport = (stats: ReportStats, outputPath: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    try {
      // Ensure directory exists
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const writeStream = fs.createWriteStream(outputPath);

      doc.pipe(writeStream);

      // --- COLOR SCHEME ---
      const darkBg = '#0b0f19';
      const textLight = '#f3f4f6';
      const textMuted = '#9ca3af';
      const brandPrimary = '#3b82f6';
      const accentGreen = '#10b981';
      const accentYellow = '#f59e0b';
      const borderCol = '#1f2937';

      // Cover block (monochromatic dark/navy gradient style banner)
      doc
        .rect(0, 0, 595.28, 160)
        .fill(darkBg);

      // Title & Headers
      doc
        .fillColor(textLight)
        .fontSize(24)
        .font('Helvetica-Bold')
        .text('GOAL TRACKER', 50, 40);

      doc
        .fillColor(brandPrimary)
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('Performance Analytics Report', 50, 70);

      doc
        .fillColor(textMuted)
        .fontSize(10)
        .font('Helvetica')
        .text(`Reporting Period: ${stats.period}`, 50, 95)
        .text(`Generated on: ${new Date().toLocaleDateString()}`, 50, 110);

      // User badge (top-right side of header banner)
      doc
        .rect(380, 35, 165, 90)
        .lineWidth(1)
        .strokeColor(borderCol)
        .fill('#111827');

      doc
        .fillColor(textLight)
        .fontSize(11)
        .font('Helvetica-Bold')
        .text(stats.name, 395, 50)
        .fontSize(9)
        .font('Helvetica')
        .fillColor(textMuted)
        .text(stats.email, 395, 65)
        .text(`Level: ${stats.level}`, 395, 85)
        .text(`Total XP: ${stats.xp}`, 395, 100);

      // --- SECTION 1: CORE STATS ---
      doc.y = 190;
      doc
        .fillColor(textLight)
        .fontSize(16)
        .font('Helvetica-Bold')
        .text('Overview Performance Metrics', 50, doc.y);

      doc
        .moveTo(50, doc.y + 5)
        .lineTo(545, doc.y + 5)
        .strokeColor(borderCol)
        .stroke();

      doc.y += 20;

      // Draw three statistics cards side-by-side
      const cardY = doc.y;
      const cardHeight = 80;
      const cardWidth = 150;
      const spacing = 12;

      // Card 1: Avg Completion Rate
      doc
        .rect(50, cardY, cardWidth, cardHeight)
        .fillAndStroke('#1f2937', borderCol);
      doc
        .fillColor(textMuted)
        .fontSize(8)
        .font('Helvetica-Bold')
        .text('AVG COMPLETION RATE', 60, cardY + 15);
      doc
        .fillColor(stats.averageCompletion >= 70 ? accentGreen : stats.averageCompletion >= 40 ? accentYellow : '#ef4444')
        .fontSize(20)
        .font('Helvetica-Bold')
        .text(`${stats.averageCompletion.toFixed(1)}%`, 60, cardY + 35);

      // Card 2: XP Gained
      doc
        .rect(50 + cardWidth + spacing, cardY, cardWidth, cardHeight)
        .fillAndStroke('#1f2937', borderCol);
      doc
        .fillColor(textMuted)
        .fontSize(8)
        .font('Helvetica-Bold')
        .text('XP EARNED', 50 + cardWidth + spacing + 10, cardY + 15);
      doc
        .fillColor(brandPrimary)
        .fontSize(20)
        .font('Helvetica-Bold')
        .text(`+${stats.xpGained} XP`, 50 + cardWidth + spacing + 10, cardY + 35);

      // Card 3: Strongest Category
      doc
        .rect(50 + (cardWidth + spacing) * 2, cardY, cardWidth, cardHeight)
        .fillAndStroke('#1f2937', borderCol);
      doc
        .fillColor(textMuted)
        .fontSize(8)
        .font('Helvetica-Bold')
        .text('STRONGEST CATEGORY', 50 + (cardWidth + spacing) * 2 + 10, cardY + 15);
      doc
        .fillColor(textLight)
        .fontSize(14)
        .font('Helvetica-Bold')
        .text(stats.strongestCategory || 'N/A', 50 + (cardWidth + spacing) * 2 + 10, cardY + 38);

      doc.y += cardHeight + 25;

      // --- SECTION 2: CATEGORY PERFORMANCE BAR CHART ---
      doc
        .fillColor(textLight)
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('Completion Rate by Category', 50, doc.y);

      doc.y += 10;

      // Draw custom visual bar chart
      const chartStartY = doc.y;
      const barHeight = 12;
      const maxBarWidth = 300;

      stats.completionRateByCategory.forEach((cat, idx) => {
        const rowY = chartStartY + idx * 25;
        doc
          .fillColor(textLight)
          .fontSize(10)
          .font('Helvetica')
          .text(cat.category, 50, rowY + 2);

        // Draw track
        doc
          .rect(180, rowY, maxBarWidth, barHeight)
          .fill('#111827');

        // Draw fill bar
        const fillWidth = (cat.completionRate / 100) * maxBarWidth;
        if (fillWidth > 0) {
          doc
            .rect(180, rowY, fillWidth, barHeight)
            .fill(brandPrimary);
        }

        // Draw percent label
        doc
          .fillColor(textMuted)
          .fontSize(9)
          .text(`${cat.completionRate.toFixed(0)}%`, 180 + maxBarWidth + 10, rowY + 2);
      });

      doc.y = chartStartY + stats.completionRateByCategory.length * 25 + 30;

      // --- SECTION 3: IMPROVEMENT SUGGESTIONS ---
      doc
        .rect(50, doc.y, 495, 75)
        .fillAndStroke('#172554', '#1e3a8a'); // glass navy styled banner

      doc
        .fillColor('#93c5fd')
        .fontSize(11)
        .font('Helvetica-Bold')
        .text('💡 Suggestions for Improvement', 65, doc.y + 12);

      doc
        .fillColor(textLight)
        .fontSize(9.5)
        .font('Helvetica')
        .text(stats.improvementSuggestions, 65, doc.y + 30, { width: 465, lineGap: 3 });

      doc.y += 95;

      // --- SECTION 4: GOAL BREAKDOWN TABLE ---
      doc
        .fillColor(textLight)
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('Individual Goal Performance Breakdown', 50, doc.y);

      doc.y += 10;
      const tableTopY = doc.y;

      // Table Header
      doc
        .rect(50, tableTopY, 495, 20)
        .fill('#1f2937');
      doc
        .fillColor(textLight)
        .fontSize(9)
        .font('Helvetica-Bold')
        .text('Goal / Metric', 60, tableTopY + 6)
        .text('Category', 240, tableTopY + 6)
        .text('Avg Completion Rate', 420, tableTopY + 6);

      let rowOffset = 20;
      stats.goalsSummary.forEach((goal, idx) => {
        const rowY = tableTopY + rowOffset;
        // Alternating background
        if (idx % 2 === 0) {
          doc
            .rect(50, rowY, 495, 20)
            .fill('#111827');
        }

        doc
          .fillColor(textLight)
          .fontSize(9)
          .font('Helvetica')
          .text(goal.name, 60, rowY + 6)
          .fillColor(textMuted)
          .text(goal.category, 240, rowY + 6)
          .fillColor(goal.rate >= 70 ? accentGreen : goal.rate >= 40 ? accentYellow : '#ef4444')
          .font('Helvetica-Bold')
          .text(`${goal.rate.toFixed(1)}% (${goal.unit})`, 420, rowY + 6);

        rowOffset += 20;
      });

      // Footer
      doc
        .fontSize(8)
        .fillColor(textMuted)
        .text('Goal Tracker Inc. - Empowering you to achieve your potential daily.', 50, 770, { align: 'center' });

      doc.end();

      writeStream.on('finish', () => {
        resolve(outputPath);
      });

      writeStream.on('error', (err) => {
        reject(err);
      });
    } catch (error) {
      reject(error);
    }
  });
};
