const { createClient } = require('@supabase/supabase-js');
const https = require('https');
const Papa = require('papaparse');

// Supabase configuration
const supabaseUrl = 'https://xtuirtaqxvbhtymjmjse.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0dWlydGFxeHZiaHR5bWptanNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk1NTgzMDcsImV4cCI6MjA3NTEzNDMwN30.diqXmpquR7lISgPkYGSGsmXRHA5_bsUV450R87NRZgs';
const supabase = createClient(supabaseUrl, supabaseKey);

// CSV files to process
const csvFiles = [
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/surat_uncleaned.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L3N1cmF0X3VuY2xlYW5lZC5jc3YiLCJpYXQiOjE3NTk5NTM2MjQsImV4cCI6MTc5MTQ4OTYyNH0.zrzzpVk1oo0qUrDaj_X_WeyRGtRBxAr1D_Y49Lf0FGU',
    tableName: 'properties',
    type: 'properties'
  },
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/dirty_cafe_sales.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L2RpcnR5X2NhZmVfc2FsZXMuY3N2IiwiaWF0IjoxNzU5OTUzNjU2LCJleHAiOjE3OTE0ODk2NTZ9.q7FreBoHd3EgC9Po8zuIecNgGyZPnfYL3IjAAK7WG6g',
    tableName: 'transactions',
    type: 'transactions'
  },
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/laptopData.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L2xhcHRvcERhdGEuY3N2IiwiaWF0IjoxNzU5OTUzNjczLCJleHAiOjE3OTE0ODk2NzN9.GRUpPAMnLPLI1hvsuUdqZlBj6j06oFYfYcgNUrGkrMo',
    tableName: 'laptops',
    type: 'laptops'
  }
];

// Fetch CSV data from URL
function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      let data = '';
      response.on('data', (chunk) => data += chunk);
      response.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

// Data cleaning functions for each table type
const cleaners = {
  properties: (row) => {
    const stats = { valid: false, reasons: [] };
    
    // Check required fields
    const requiredFields = [
      'property_name', 'areaWithType', 'square_feet', 'transaction',
      'status', 'floor', 'furnishing', 'facing', 'description',
      'price_per_sqft', 'price'
    ];
    
    for (const field of requiredFields) {
      if (!row[field] || row[field].trim() === '') {
        stats.reasons.push(`Missing required field: ${field}`);
        return stats;
      }
    }
    
    // Trim all string fields
    const cleaned = {};
    for (const key in row) {
      cleaned[key] = typeof row[key] === 'string' ? row[key].trim() : row[key];
    }
    
    stats.valid = true;
    stats.cleanedRow = cleaned;
    return stats;
  },

  transactions: (row) => {
    const stats = { valid: false, reasons: [] };
    
    // Check required fields
    const requiredFields = [
      'Transaction ID', 'Item', 'Quantity', 'Price Per Unit',
      'Total Spent', 'Payment Method', 'Location', 'Transaction Date'
    ];
    
    for (const field of requiredFields) {
      if (!row[field] || row[field].toString().trim() === '') {
        stats.reasons.push(`Missing required field: ${field}`);
        return stats;
      }
    }
    
    // Check for ERROR values
    if (row['Total Spent'] === 'ERROR') {
      stats.reasons.push('Invalid Total Spent value: ERROR');
      return stats;
    }
    
    // Check for UNKNOWN values
    if (row['Payment Method'] === 'UNKNOWN' || row['Location'] === 'UNKNOWN') {
      stats.reasons.push('Contains UNKNOWN values in critical fields');
      return stats;
    }
    
    // Validate and parse numeric fields
    const quantity = parseInt(row['Quantity']);
    if (isNaN(quantity)) {
      stats.reasons.push(`Invalid Quantity: ${row['Quantity']}`);
      return stats;
    }
    
    const pricePerUnit = parseFloat(row['Price Per Unit']);
    if (isNaN(pricePerUnit)) {
      stats.reasons.push(`Invalid Price Per Unit: ${row['Price Per Unit']}`);
      return stats;
    }
    
    const totalSpent = parseFloat(row['Total Spent']);
    if (isNaN(totalSpent)) {
      stats.reasons.push(`Invalid Total Spent: ${row['Total Spent']}`);
      return stats;
    }
    
    // Validate date format (YYYY-MM-DD)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(row['Transaction Date'])) {
      stats.reasons.push(`Invalid date format: ${row['Transaction Date']}`);
      return stats;
    }
    
    // Create cleaned row
    const cleaned = {
      'Transaction ID': row['Transaction ID'].trim(),
      'Item': row['Item'].trim(),
      'Quantity': quantity,
      'Price Per Unit': pricePerUnit,
      'Total Spent': totalSpent.toString(),
      'Payment Method': row['Payment Method'].trim(),
      'Location': row['Location'].trim(),
      'Transaction Date': row['Transaction Date']
    };
    
    stats.valid = true;
    stats.cleanedRow = cleaned;
    return stats;
  },

  laptops: (row) => {
    const stats = { valid: false, reasons: [] };
    
    // Check required fields
    const requiredFields = [
      'Unnamed: 0', 'Company', 'TypeName', 'Inches', 'ScreenResolution',
      'Cpu', 'Ram', 'Memory', 'Gpu', 'OpSys', 'Weight', 'Price'
    ];
    
    for (const field of requiredFields) {
      if (row[field] === undefined || row[field] === null || row[field].toString().trim() === '') {
        stats.reasons.push(`Missing required field: ${field}`);
        return stats;
      }
    }
    
    // Validate numeric fields
    const unnamed = parseInt(row['Unnamed: 0']);
    if (isNaN(unnamed)) {
      stats.reasons.push(`Invalid Unnamed: 0 value: ${row['Unnamed: 0']}`);
      return stats;
    }
    
    const inches = parseFloat(row['Inches']);
    if (isNaN(inches)) {
      stats.reasons.push(`Invalid Inches value: ${row['Inches']}`);
      return stats;
    }
    
    const price = parseFloat(row['Price']);
    if (isNaN(price)) {
      stats.reasons.push(`Invalid Price value: ${row['Price']}`);
      return stats;
    }
    
    // Create cleaned row
    const cleaned = {
      'Unnamed: 0': unnamed,
      'Company': row['Company'].trim(),
      'TypeName': row['TypeName'].trim(),
      'Inches': inches,
      'ScreenResolution': row['ScreenResolution'].trim(),
      'Cpu': row['Cpu'].trim(),
      'Ram': row['Ram'].trim(),
      'Memory': row['Memory'].trim(),
      'Gpu': row['Gpu'].trim(),
      'OpSys': row['OpSys'].trim(),
      'Weight': row['Weight'].trim(),
      'Price': price
    };
    
    stats.valid = true;
    stats.cleanedRow = cleaned;
    return stats;
  }
};

// Process a single CSV file
async function processCSV(csvConfig) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Processing: ${csvConfig.tableName}`);
  console.log('='.repeat(60));
  
  try {
    // Fetch CSV data
    const csvData = await fetchCSV(csvConfig.url);
    
    // Parse CSV
    const parsed = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false
    });
    
    const totalRows = parsed.data.length;
    const validRows = [];
    const invalidRows = [];
    
    // Clean each row
    for (let i = 0; i < parsed.data.length; i++) {
      const row = parsed.data[i];
      const result = cleaners[csvConfig.type](row);
      
      if (result.valid) {
        validRows.push(result.cleanedRow);
      } else {
        invalidRows.push({
          rowIndex: i + 2, // +2 for header and 0-indexing
          row: row,
          reasons: result.reasons
        });
      }
    }
    
    // Print statistics
    console.log(`\nStatistics:`);
    console.log(`  Total rows: ${totalRows}`);
    console.log(`  Valid rows: ${validRows.length}`);
    console.log(`  Invalid rows: ${invalidRows.length}`);
    
    if (invalidRows.length > 0) {
      console.log(`\nInvalid rows details:`);
      invalidRows.forEach(invalid => {
        console.log(`  Row ${invalid.rowIndex}: ${invalid.reasons.join(', ')}`);
      });
    }
    
    // Insert valid rows into Supabase
    if (validRows.length > 0) {
      console.log(`\nInserting ${validRows.length} rows into ${csvConfig.tableName}...`);
      
      // Insert in batches of 1000
      const batchSize = 1000;
      for (let i = 0; i < validRows.length; i += batchSize) {
        const batch = validRows.slice(i, i + batchSize);
        const { data, error } = await supabase
          .from(csvConfig.tableName)
          .insert(batch);
        
        if (error) {
          console.error(`Error inserting batch ${i / batchSize + 1}:`, error);
        } else {
          console.log(`  Batch ${i / batchSize + 1}: Inserted ${batch.length} rows`);
        }
      }
      
      console.log(`✓ Successfully processed ${csvConfig.tableName}`);
    } else {
      console.log(`⚠ No valid rows to insert for ${csvConfig.tableName}`);
    }
    
  } catch (error) {
    console.error(`Error processing ${csvConfig.tableName}:`, error);
  }
}

// Main execution
async function main() {
  console.log('Starting CSV data cleaning and import process...\n');
  
  for (const csvConfig of csvFiles) {
    await processCSV(csvConfig);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('All CSV files processed!');
  console.log('='.repeat(60));
}

main();