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
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/csv/products.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJjc3YvcHJvZHVjdHMuY3N2IiwiaWF0IjoxNzU5ODUzMTcwLCJleHAiOjE3OTEzODkxNzB9.5NyptdMdQN0WEr4jefc26YZXJ0HvzTyKAp7V5cWDcpA',
    tableName: 'products',
  }
];

// Function to clean data
const cleanData = (data) => {
  return data
    .map(row => {
      const cleanedRow = {};

      for (const key of Object.keys(row)) {
        let value = row[key];

        // Trim whitespace
        if (typeof value === 'string') {
          value = value.trim();
        }

        // Check if value is missing (empty string, null, or undefined)
        if (value === '' || value === null || value === undefined) {
          return null; // Mark row for removal
        }

        // Handle percentage values (e.g., "30%")
        if (typeof value === 'string' && value.includes('%')) {
          value = value.replace('%', ''); // Simply remove the "%" symbol
        }

        // Handle currency values (e.g., "$900")
        if (typeof value === 'string' && value.startsWith('$')) {
          value = value.replace('$', '').replace(/,/g, ''); // Remove the "$" symbol and commas
          const numValue = parseFloat(value);
          if (!isNaN(numValue)) {
            value = numValue;
          }
        }

        // Handle numbers with commas (e.g., "1,000" -> "1000")
        if (typeof value === 'string' && /^[\d,]+\.?\d*$/.test(value)) {
          value = value.replace(/,/g, ''); // Remove commas
          const numValue = parseFloat(value);
          if (!isNaN(numValue)) {
            value = numValue;
          }
        }

        cleanedRow[key] = value;
      }

      return cleanedRow;
    })
    .filter(row => row !== null); // Remove rows with missing values
};

// Function to process and insert CSV into Supabase
const processCsvFile = async (fileUrl, tableName) => {
  https.get(fileUrl, (response) => {
    let csvData = '';

    response.on('data', chunk => {
      csvData += chunk;
    });

    response.on('end', async () => {
      // Parse the CSV using PapaParse
      Papa.parse(csvData, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: false, // Keep as strings to handle manually
        complete: async (result) => {
          console.log(`Raw rows for ${tableName}:`, result.data.length);

          // Clean the parsed data
          const cleanedData = cleanData(result.data);

          console.log(`Cleaned rows for ${tableName}:`, cleanedData.length);
          console.log(`Sample cleaned data:`, cleanedData.slice(0, 3));

          if (cleanedData.length === 0) {
            console.log(`No valid data to insert into ${tableName}`);
            return;
          }

          // Insert the cleaned rows into the Supabase table
          const { data, error } = await supabase
            .from(tableName)
            .insert(cleanedData);

          if (error) {
            console.error(`Error inserting data into ${tableName}:`, error);
          } else {
            console.log(`Data inserted successfully into ${tableName}. Rows inserted: ${cleanedData.length}`);
          }
        },
        error: (error) => {
          console.error(`Error parsing CSV for ${tableName}:`, error);
        }
      });
    });
  }).on('error', (error) => {
    console.error(`Error fetching CSV from ${fileUrl}:`, error);
  });
};

// Loop through the CSV files and process each one
csvFiles.forEach(csvFile => {
  processCsvFile(csvFile.url, csvFile.tableName);
});
