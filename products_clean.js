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
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/csv/products.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJjc3YvcHJvZHVjdHMuY3N2IiwiaWF0IjoxNzU5OTEzMDk2LCJleHAiOjE3OTE0NDkwOTZ9.CBXX1oTURv1Z0IMd5R6GDjiKaaXejrhgCzk9z50YnI8',
    tableName: 'products',
  }
];


// Fetch CSV data from URL
function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      let data = '';
      response.on('data', (chunk) => data += chunk);
      response.on('end', () => resolve(data));
      response.on('error', reject);
    }).on('error', reject);
  });
}

// Parse date from DD-MM-YYYY format
function parseDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  
  const trimmed = dateStr.trim();
  const parts = trimmed.split('-');
  
  if (parts.length !== 3) return null;
  
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);
  
  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  
  // Create date object (month is 0-indexed in JavaScript)
  const date = new Date(year, month - 1, day);
  
  // Validate the date is valid
  if (date.getDate() !== day || date.getMonth() !== month - 1 || date.getFullYear() !== year) {
    return null;
  }
  
  // Return in YYYY-MM-DD format for PostgreSQL
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Parse price with currency symbol and commas
function parsePrice(priceStr) {
  if (priceStr === null || priceStr === undefined) return null;
  
  const str = String(priceStr).trim();
  if (str === '') return null;
  
  // Remove currency symbols and commas
  const cleaned = str.replace(/[$,]/g, '');
  const num = parseFloat(cleaned);
  
  return isNaN(num) ? null : num;
}

// Parse percentage
function parsePercentage(percentStr) {
  if (percentStr === null || percentStr === undefined) return null;
  
  const str = String(percentStr).trim();
  if (str === '') return null;
  
  // Remove % symbol
  const cleaned = str.replace(/%/g, '');
  const num = parseFloat(cleaned);
  
  return isNaN(num) ? null : num;
}

// Parse boolean
function parseBoolean(boolStr) {
  if (boolStr === null || boolStr === undefined) return null;
  
  const str = String(boolStr).trim().toUpperCase();
  
  if (str === 'TRUE' || str === '1' || str === 'YES') return true;
  if (str === 'FALSE' || str === '0' || str === 'NO') return false;
  
  return null;
}

// Clean and validate row
function cleanRow(row, rowIndex) {
  const errors = [];
  
  // Clean name (required string)
  const name = row.name ? String(row.name).trim() : null;
  if (!name) {
    errors.push('Missing required field: name');
  }
  
  // Clean sale_price (required numeric)
  const sale_price = parsePrice(row.sale_price);
  if (sale_price === null) {
    errors.push('Missing or invalid sale_price');
  }
  
  // Clean sale_date (required date)
  const sale_date = parseDate(row.sale_date);
  if (!sale_date) {
    errors.push('Missing or invalid sale_date');
  }
  
  // Clean discount (required numeric)
  const discount = parsePercentage(row.discount);
  if (discount === null) {
    errors.push('Missing or invalid discount');
  }
  
  // Clean available (required boolean)
  const available = parseBoolean(row.available);
  if (available === null) {
    errors.push('Missing or invalid available');
  }
  
  // Return result
  if (errors.length > 0) {
    return {
      valid: false,
      errors: errors,
      rowIndex: rowIndex
    };
  }
  
  return {
    valid: true,
    data: {
      name,
      sale_price,
      sale_date,
      discount,
      available
    }
  };
}

// Process CSV file
async function processCSVFile(fileConfig) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Processing: ${fileConfig.url}`);
  console.log(`Table: ${fileConfig.tableName}`);
  console.log('='.repeat(60));
  
  try {
    // Fetch CSV data
    console.log('Fetching CSV data...');
    const csvData = await fetchCSV(fileConfig.url);
    
    // Parse CSV
    console.log('Parsing CSV...');
    const parseResult = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false, // Keep as strings for custom parsing
      transformHeader: (header) => header.trim()
    });
    
    const rows = parseResult.data;
    console.log(`Total rows found: ${rows.length}`);
    
    // Clean and validate data
    console.log('\nCleaning and validating data...');
    const validRows = [];
    const invalidRows = [];
    
    rows.forEach((row, index) => {
      const result = cleanRow(row, index + 2); // +2 for 1-based index and header row
      
      if (result.valid) {
        validRows.push(result.data);
      } else {
        invalidRows.push({
          rowIndex: result.rowIndex,
          errors: result.errors,
          originalData: row
        });
      }
    });
    
    // Print statistics
    console.log('\n' + '-'.repeat(60));
    console.log('STATISTICS');
    console.log('-'.repeat(60));
    console.log(`Total rows processed: ${rows.length}`);
    console.log(`Valid rows: ${validRows.length}`);
    console.log(`Invalid rows: ${invalidRows.length}`);
    
    // Print invalid rows details
    if (invalidRows.length > 0) {
      console.log('\n' + '-'.repeat(60));
      console.log('INVALID ROWS DETAILS');
      console.log('-'.repeat(60));
      
      invalidRows.forEach((invalid) => {
        console.log(`\nRow ${invalid.rowIndex}:`);
        console.log(`  Errors: ${invalid.errors.join(', ')}`);
        console.log(`  Data: ${JSON.stringify(invalid.originalData)}`);
      });
    }
    
    // Insert valid rows into Supabase
    if (validRows.length > 0) {
      console.log('\n' + '-'.repeat(60));
      console.log('INSERTING DATA INTO SUPABASE');
      console.log('-'.repeat(60));
      
      // Insert in batches of 1000
      const batchSize = 1000;
      let insertedCount = 0;
      
      for (let i = 0; i < validRows.length; i += batchSize) {
        const batch = validRows.slice(i, i + batchSize);
        
        // Insert without specifying id - let SERIAL auto-increment handle it
        const { data, error } = await supabase
          .from(fileConfig.tableName)
          .insert(batch)
          .select(); // Optional: returns inserted rows with auto-generated ids
        
        if (error) {
          console.error(`Error inserting batch ${Math.floor(i / batchSize) + 1}:`, error);
          throw error;
        }
        
        insertedCount += batch.length;
        console.log(`Inserted ${insertedCount}/${validRows.length} rows...`);
      }
      
      console.log(`\n✓ Successfully inserted ${insertedCount} rows into ${fileConfig.tableName}`);
    } else {
      console.log('\n⚠ No valid rows to insert');
    }
    
  } catch (error) {
    console.error(`\n✗ Error processing file:`, error);
    throw error;
  }
}

// Main execution
async function main() {
  console.log('Starting CSV processing...\n');
  
  for (const fileConfig of csvFiles) {
    try {
      await processCSVFile(fileConfig);
    } catch (error) {
      console.error(`Failed to process ${fileConfig.url}:`, error);
      // Continue with next file
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('Processing complete!');
  console.log('='.repeat(60));
}

// Run the script
main().catch(console.error);