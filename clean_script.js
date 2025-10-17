const { createClient } = require('@supabase/supabase-js');
const https = require('https');
const Papa = require('papaparse');

// Replace with your actual Supabase URL and API key
const supabaseUrl = 'https://xtuirtaqxvbhtymjmjse.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0dWlydGFxeHZiaHR5bWptanNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk1NTgzMDcsImV4cCI6MjA3NTEzNDMwN30.diqXmpquR7lISgPkYGSGsmXRHA5_bsUV450R87NRZgs';

// Initialize Supabase client
const supabase = createClient(supabaseUrl, supabaseKey);

// Array of CSV URLs and corresponding table names
const csvFiles = [
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/csv/sales_data_sample.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJjc3Yvc2FsZXNfZGF0YV9zYW1wbGUuY3N2IiwiaWF0IjoxNzU5OTA2NDczLCJleHAiOjE3OTE0NDI0NzN9.n9YQ1JWf-mz8SurSM5qL3JULdWVAOyQraznZSJcnsdo',
    tableName: 'orders',
  }
];

// Statistics tracking
const stats = {
  totalRows: 0,
  validRows: 0,
  droppedRows: 0,
  dropReasons: {}
};

// Helper function to add drop reason
function addDropReason(reason) {
  stats.droppedRows++;
  stats.dropReasons[reason] = (stats.dropReasons[reason] || 0) + 1;
}

// Helper function to fetch CSV from URL
function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      let data = '';
      response.on('data', (chunk) => {
        data += chunk;
      });
      response.on('end', () => {
        resolve(data);
      });
    }).on('error', (error) => {
      reject(error);
    });
  });
}

// Clean and validate a single row
function cleanRow(row) {
  // Check for missing required fields
  const requiredFields = ['name', 'sale_price', 'sale_date', 'discount', 'available'];
  
  for (const field of requiredFields) {
    if (!row[field] || row[field].toString().trim() === '') {
      addDropReason(`Missing required field: ${field}`);
      return null;
    }
  }

  // Create cleaned row object
  const cleanedRow = {
    name: row.name.toString().trim(),
    sale_price: row.sale_price.toString().trim(),
    sale_date: row.sale_date.toString().trim(),
    discount: row.discount.toString().trim(),
    available: row.available.toString().trim()
  };

  // Validate name (should be non-empty string)
  if (cleanedRow.name.length === 0) {
    addDropReason('Empty name field');
    return null;
  }

  // Validate sale_price (should contain numbers, may have currency symbols)
  const pricePattern = /[\d,\.]+/;
  if (!pricePattern.test(cleanedRow.sale_price)) {
    addDropReason('Invalid sale_price format');
    return null;
  }

  // Validate sale_date (should match DD-MM-YYYY or similar date formats)
  const datePattern = /^\d{2}[-\/]\d{2}[-\/]\d{4}$/;
  if (!datePattern.test(cleanedRow.sale_date)) {
    addDropReason('Invalid sale_date format (expected DD-MM-YYYY)');
    return null;
  }

  // Validate discount (should contain numbers, may have % symbol)
  const discountPattern = /[\d\.]+/;
  if (!discountPattern.test(cleanedRow.discount)) {
    addDropReason('Invalid discount format');
    return null;
  }

  // Validate available (should be TRUE, FALSE, 0, 1, or similar boolean values)
  const availableNormalized = cleanedRow.available.toUpperCase();
  if (!['TRUE', 'FALSE', '1', '0', 'YES', 'NO'].includes(availableNormalized)) {
    addDropReason('Invalid available format (expected TRUE/FALSE/1/0)');
    return null;
  }

  stats.validRows++;
  return cleanedRow;
}

// Process CSV file
async function processCSV(csvConfig) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Processing: ${csvConfig.url}`);
  console.log(`Target table: ${csvConfig.tableName}`);
  console.log('='.repeat(60));

  try {
    // Fetch CSV data
    console.log('Fetching CSV data...');
    const csvData = await fetchCSV(csvConfig.url);

    // Parse CSV
    console.log('Parsing CSV...');
    const parseResult = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false, // Keep as strings for custom validation
      transformHeader: (header) => header.trim() // Trim whitespace from headers
    });

    stats.totalRows = parseResult.data.length;
    console.log(`Total rows found: ${stats.totalRows}`);

    // Clean data
    console.log('Cleaning data...');
    const cleanedData = [];
    
    for (let i = 0; i < parseResult.data.length; i++) {
      const row = parseResult.data[i];
      const cleanedRow = cleanRow(row);
      
      if (cleanedRow) {
        cleanedData.push(cleanedRow);
      }
    }

    // Display statistics
    console.log('\n--- CLEANING STATISTICS ---');
    console.log(`Total rows processed: ${stats.totalRows}`);
    console.log(`Valid rows: ${stats.validRows}`);
    console.log(`Dropped rows: ${stats.droppedRows}`);
    
    if (stats.droppedRows > 0) {
      console.log('\nDrop reasons breakdown:');
      for (const [reason, count] of Object.entries(stats.dropReasons)) {
        console.log(`  - ${reason}: ${count}`);
      }
    }

    // Insert into Supabase
    if (cleanedData.length > 0) {
      console.log(`\nInserting ${cleanedData.length} rows into Supabase...`);
      
      // Insert in batches of 100 (Supabase recommendation)
      const batchSize = 100;
      let insertedCount = 0;
      
      for (let i = 0; i < cleanedData.length; i += batchSize) {
        const batch = cleanedData.slice(i, i + batchSize);
        const { data, error } = await supabase
          .from(csvConfig.tableName)
          .insert(batch);
        
        if (error) {
          console.error(`Error inserting batch ${Math.floor(i / batchSize) + 1}:`, error);
          throw error;
        }
        
        insertedCount += batch.length;
        console.log(`  Inserted: ${insertedCount}/${cleanedData.length}`);
      }
      
      console.log('✓ Data import completed successfully!');
    } else {
      console.log('\n⚠ No valid rows to insert.');
    }

  } catch (error) {
    console.error('Error processing CSV:', error);
    throw error;
  }
}

// Main execution
async function main() {
  console.log('Starting CSV import process...\n');
  
  for (const csvConfig of csvFiles) {
    // Reset statistics for each file
    stats.totalRows = 0;
    stats.validRows = 0;
    stats.droppedRows = 0;
    stats.dropReasons = {};
    
    await processCSV(csvConfig);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('All CSV files processed!');
  console.log('='.repeat(60));
}

// Run the script
main().catch(console.error);