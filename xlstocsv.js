const fs = require('fs');
const path = require('path');
const axios = require('axios');
const XLSX = require('xlsx');
const { promisify } = require('util');
const stream = require('stream');
const pipeline = promisify(stream.pipeline);

// Array of URLs or local file paths to Excel files
const excelFiles = [
  'https://ragpdf1.blob.core.windows.net/rag-pdf-uploads/uncleaned bike sales data.xlsx',
];
const outputDir = './output'; // Directory where CSV files will be saved

// Function to download the Excel file from a remote URL
async function downloadExcelFile(url) {
  const tempFilePath = path.join(__dirname, 'downloaded_excel.xlsx');  // Save the downloaded file locally
  const writer = fs.createWriteStream(tempFilePath);

  // Download the file using axios (only if URL is provided)
  const response = await axios({
    url,
    method: 'GET',
    responseType: 'stream',
  });

  // Pipe the downloaded file to the local file
  await pipeline(response.data, writer);
  return tempFilePath;
}

// Function to convert all sheets of the Excel file to CSV files
function convertExcelToCsv(filePath, outputDir) {
  // Read the Excel file
  const workbook = XLSX.readFile(filePath);

  // Create the output directory if it doesn't exist
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
  }

  // Iterate through all sheets in the Excel file
  workbook.SheetNames.forEach(sheetName => {
    // Get the data from the sheet
    const sheet = workbook.Sheets[sheetName];
    
    // Convert the sheet to CSV format
    const csvData = XLSX.utils.sheet_to_csv(sheet);

    // Define the path for the CSV file
    const csvFilePath = path.join(outputDir, `${path.basename(filePath, '.xlsx')}_${sheetName}.csv`);

    // Save the CSV file
    fs.writeFileSync(csvFilePath, csvData);
    console.log(`Sheet "${sheetName}" from "${filePath}" has been saved as ${csvFilePath}`);
  });
}

// Main function to download and process multiple Excel files
async function processExcelFiles(files) {
  for (const file of files) {
    try {
      let filePath = file;
      
      // If the file is a URL, download it
      if (file.startsWith('http://') || file.startsWith('https://')) {
        console.log(`Downloading file from ${file}...`);
        filePath = await downloadExcelFile(file);  // Download the file
      }

      console.log(`Processing file: ${filePath}`);
      convertExcelToCsv(filePath, outputDir); // Convert and save as CSV
    } catch (error) {
      console.error('Error processing file:', error);
    }
  }
}

// Call the main function to process the Excel files (URLs or local file paths)
processExcelFiles(excelFiles);
