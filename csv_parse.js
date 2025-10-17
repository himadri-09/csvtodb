const Papa = require('papaparse');
const https = require('https');
const http = require('http');

// Replace with your CSV file URLs
const csvUrls = [
  'https://ragpdf1.blob.core.windows.net/rag-pdf-uploads/downloaded_excel_Bike Sales.csv'

];

async function extractCSVData(url) {
  try {
    const client = url.startsWith('https') ? https : http;
    
    const csvText = await new Promise((resolve, reject) => {
      client.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve(data));
        res.on('error', reject);
      }).on('error', reject);
    });

    const result = Papa.parse(csvText, {
      header: false,
      skipEmptyLines: true,
      delimiter: '',
      delimitersToGuess: [',', '\t', '|', ';']
    });

    // Header (first row) - comma separated
    console.log(result.data[0].join(','));
    
    // Next 4 rows for sample data
    result.data.slice(1, 5).forEach(row => {
      console.log(row.join(','));
    });
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Process all CSV URLs
(async () => {
  for (let i = 0; i < csvUrls.length; i++) {
    console.log(`\n--- CSV ${i + 1} ---`);
    await extractCSVData(csvUrls[i]);
  }
})();