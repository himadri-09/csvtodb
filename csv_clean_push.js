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
    url: 'https://ragpdf1.blob.core.windows.net/rag-pdf-uploads/downloaded_excel_Bike Sales.csv',
    tableName: 'products',
  },
];

// Statistics tracker
const stats = {
  totalRows: 0,
  validRows: 0,
  droppedRows: 0,
  dropReasons: {}
};

// Helper function to track drop reasons
function trackDropReason(reason) {
  stats.droppedRows++;
  stats.dropReasons[reason] = (stats.dropReasons[reason] || 0) + 1;
}

// Helper function to parse date from M/D/YY format
function parseDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  
  const parts = dateStr.trim().split('/');
  if (parts.length !== 3) return null;
  
  const month = parseInt(parts[0]);
  const day = parseInt(parts[1]);
  let year = parseInt(parts[2]);
  
  // Convert 2-digit year to 4-digit (assuming 20xx for years 00-99)
  if (year < 100) {
    year += 2000;
  }
  
  // Validate ranges
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  
  // Create date string in YYYY-MM-DD format
  const dateObj = new Date(year, month - 1, day);
  if (isNaN(dateObj.getTime())) return null;
  
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Helper function to parse numeric values with commas
function parseNumeric(value) {
  if (value === null || value === undefined || value === '') return null;
  
  // Remove dollar signs, commas, and spaces
  const cleaned = String(value).replace(/[$,\s]/g, '');
  const num = parseFloat(cleaned);
  
  return isNaN(num) ? null : num;
}

// Helper function to parse integer values
function parseInt(value) {
  if (value === null || value === undefined || value === '') return null;
  
  const num = Number(value);
  return (Number.isInteger(num) && !isNaN(num)) ? num : null;
}

// Clean and validate a single row
function cleanRow(row) {
  const cleaned = {};
  
  // Required string fields - trim whitespace
  const requiredStringFields = [
    'Sales_Order #', 'Month', 'Age_Group', 'Customer_Gender',
    'Country', 'State', 'Product_Category', 'Sub_Category', 'Product_Description'
  ];
  
  for (const field of requiredStringFields) {
    const value = row[field];
    if (!value || typeof value !== 'string' || value.trim() === '') {
      return { valid: false, reason: `Missing required field: ${field}` };
    }
    cleaned[field] = value.trim();
  }
  
  // Date field
  cleaned.Date = parseDate(row.Date);
  if (!cleaned.Date) {
    return { valid: false, reason: 'Invalid Date format' };
  }
  
  // Integer fields
  const integerFields = ['Day', 'Year', 'Customer_Age', 'Order_Quantity'];
  for (const field of integerFields) {
    cleaned[field] = parseInt(row[field]);
    if (cleaned[field] === null) {
      return { valid: false, reason: `Invalid integer for ${field}` };
    }
  }
  
  // Numeric (decimal) fields
  const numericFields = ['Unit_Cost', 'Unit_Price', 'Profit', 'Cost', 'Revenue'];
  for (const field of numericFields) {
    cleaned[field] = parseNumeric(row[' ' + field + ' '] || row[field]);
    if (cleaned[field] === null) {
      return { valid: false, reason: `Invalid numeric for ${field}` };
    }
  }
  
  return { valid: true, data: cleaned };
}

// Fetch and process CSV
async function processCSV(csvConfig) {
  console.log(`\n📥 Processing CSV from: ${csvConfig.url}`);
  console.log(`📊 Target table: ${csvConfig.tableName}\n`);
  
  return new Promise((resolve, reject) => {
    https.get(csvConfig.url, (response) => {
      let csvData = '';
      
      response.on('data', (chunk) => {
        csvData += chunk;
      });
      
      response.on('end', async () => {
        // Parse CSV
        Papa.parse(csvData, {
          header: true,
          skipEmptyLines: true,
          complete: async (results) => {
            console.log(`✅ CSV parsed successfully`);
            console.log(`📋 Total rows in CSV: ${results.data.length}\n`);
            
            stats.totalRows = results.data.length;
            const validRows = [];
            
            // Clean each row
            for (let i = 0; i < results.data.length; i++) {
              const result = cleanRow(results.data[i]);
              
              if (result.valid) {
                validRows.push(result.data);
                stats.validRows++;
              } else {
                trackDropReason(result.reason);
              }
            }
            
            console.log(`🧹 Data cleaning complete:`);
            console.log(`   ✅ Valid rows: ${stats.validRows}`);
            console.log(`   ❌ Dropped rows: ${stats.droppedRows}\n`);
            
            if (stats.droppedRows > 0) {
              console.log(`📊 Drop reasons breakdown:`);
              for (const [reason, count] of Object.entries(stats.dropReasons)) {
                console.log(`   • ${reason}: ${count}`);
              }
              console.log();
            }
            
            // Insert data in batches
            if (validRows.length > 0) {
              console.log(`💾 Inserting ${validRows.length} rows into Supabase...`);
              
              const batchSize = 1000;
              let inserted = 0;
              
              for (let i = 0; i < validRows.length; i += batchSize) {
                const batch = validRows.slice(i, i + batchSize);
                
                const { data, error } = await supabase
                  .from(csvConfig.tableName)
                  .insert(batch);
                
                if (error) {
                  console.error(`❌ Error inserting batch ${i / batchSize + 1}:`, error);
                  reject(error);
                  return;
                }
                
                inserted += batch.length;
                console.log(`   ✅ Inserted ${inserted}/${validRows.length} rows`);
              }
              
              console.log(`\n✨ Successfully inserted all ${validRows.length} rows!\n`);
            } else {
              console.log(`⚠️  No valid rows to insert.\n`);
            }
            
            resolve();
          },
          error: (error) => {
            console.error('❌ Error parsing CSV:', error);
            reject(error);
          }
        });
      });
    }).on('error', (error) => {
      console.error('❌ Error fetching CSV:', error);
      reject(error);
    });
  });
}

// Main execution
async function main() {
  console.log('🚀 Starting CSV import process...\n');
  
  for (const csvConfig of csvFiles) {
    try {
      await processCSV(csvConfig);
    } catch (error) {
      console.error(`❌ Failed to process ${csvConfig.url}:`, error);
    }
  }
  
  console.log('🎉 All CSV files processed!');
  console.log('\n📊 Final Statistics:');
  console.log(`   Total rows processed: ${stats.totalRows}`);
  console.log(`   Successfully inserted: ${stats.validRows}`);
  console.log(`   Total dropped: ${stats.droppedRows}`);
}

// Run the script
main().catch(console.error);