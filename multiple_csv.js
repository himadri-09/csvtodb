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
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/dirty_v3_path.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L2RpcnR5X3YzX3BhdGguY3N2IiwiaWF0IjoxNzU5OTI4MTEzLCJleHAiOjE3OTE0NjQxMTN9.ZJe2xdGJwNQ1FfKAnB-eRdrbFl-XoSJpn5aWdD8dxXk',
    tableName: 'medical_data',
    type: 'medical'
  },
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/Ecommerce_Sales_Data_2024_2025.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L0Vjb21tZXJjZV9TYWxlc19EYXRhXzIwMjRfMjAyNS5jc3YiLCJpYXQiOjE3NTk5MjgxNjEsImV4cCI6MTc5MTQ2NDE2MX0.XuwTvzrrCTNgIOSKkSBkxuQe4H1gfnpXMf6yuLZ1MIs',
    tableName: 'sales_data',
    type: 'sales'
  },
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/Foodpanda%20Analysis%20Dataset.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L0Zvb2RwYW5kYSBBbmFseXNpcyBEYXRhc2V0LmNzdiIsImlhdCI6MTc1OTkyODE3NiwiZXhwIjoxNzkxNDY0MTc2fQ.4F5Y9UD1pg-iDtnH-0wgMgDFqVtuL-wh7AXOrxhYZno',
    tableName: 'customer_orders',
    type: 'orders'
  },
  {
    url: 'https://xtuirtaqxvbhtymjmjse.supabase.co/storage/v1/object/sign/new_csv/global_house_purchase_dataset.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zMzYzNjgxYi03YWI5LTRmZjItOGY3YS03NmYyNjI4MmU5MmMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJuZXdfY3N2L2dsb2JhbF9ob3VzZV9wdXJjaGFzZV9kYXRhc2V0LmNzdiIsImlhdCI6MTc1OTkyODE5NiwiZXhwIjoxNzkxNDY0MTk2fQ.vSD5_fDFGfKkRT-VzieoRTkAsuHM4_2Vo5OoRrry1xI',
    tableName: 'property_data',
    type: 'property'
  }
];

// Fetch CSV from URL
function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      let data = '';
      response.on('data', (chunk) => data += chunk);
      response.on('end', () => resolve(data));
      response.on('error', reject);
    });
  });
}

// Data type validation helpers
function isValidNumber(value) {
  return value !== null && value !== undefined && value !== '' && !isNaN(Number(value));
}

function isValidInteger(value) {
  return isValidNumber(value) && Number.isInteger(Number(value));
}

function parseNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return isNaN(num) ? null : num;
}

function parseInteger(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return isNaN(num) || !Number.isInteger(num) ? null : Math.floor(num);
}

function parseDate(dateStr) {
  if (!dateStr || dateStr.trim() === '') return null;
  
  // Handle various date formats
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return null;
  
  // Return in YYYY-MM-DD format
  return date.toISOString().split('T')[0];
}

// Clean Medical Data (CSV 1)
function cleanMedicalData(row) {
  const errors = [];
  
  // All fields are optional in medical data based on sample
  const cleanedRow = {
    Age: parseNumber(row.Age),
    Gender: row.Gender ? row.Gender.trim() : null,
    'Medical Condition': row['Medical Condition'] ? row['Medical Condition'].trim() : null,
    Glucose: parseNumber(row.Glucose),
    'Blood Pressure': parseNumber(row['Blood Pressure']),
    BMI: parseNumber(row.BMI),
    'Oxygen Saturation': parseNumber(row['Oxygen Saturation']),
    LengthOfStay: parseInteger(row.LengthOfStay),
    Cholesterol: parseNumber(row.Cholesterol),
    Triglycerides: parseNumber(row.Triglycerides),
    HbA1c: parseNumber(row.HbA1c),
    Smoking: parseInteger(row.Smoking),
    Alcohol: parseInteger(row.Alcohol),
    'Physical Activity': parseNumber(row['Physical Activity']),
    'Diet Score': parseNumber(row['Diet Score']),
    'Family History': parseInteger(row['Family History']),
    'Stress Level': parseNumber(row['Stress Level']),
    'Sleep Hours': parseNumber(row['Sleep Hours']),
    random_notes: row.random_notes ? row.random_notes.trim() : null,
    noise_col: parseNumber(row.noise_col)
  };
  
  return { valid: true, data: cleanedRow, errors };
}

// Clean Sales Data (CSV 2)
function cleanSalesData(row) {
  const errors = [];
  
  // Required fields validation
  const requiredFields = [
    'Order ID', 'Order Date', 'Customer Name', 'Region', 'City',
    'Category', 'Sub-Category', 'Product Name', 'Quantity',
    'Unit Price', 'Discount', 'Sales', 'Profit', 'Payment Mode'
  ];
  
  for (const field of requiredFields) {
    if (!row[field] || String(row[field]).trim() === '') {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  // Validate numeric fields
  if (!isValidInteger(row['Order ID'])) errors.push('Invalid Order ID');
  if (!isValidInteger(row.Quantity)) errors.push('Invalid Quantity');
  if (!isValidInteger(row.Discount)) errors.push('Invalid Discount');
  if (!isValidNumber(row['Unit Price'])) errors.push('Invalid Unit Price');
  if (!isValidNumber(row.Sales)) errors.push('Invalid Sales');
  if (!isValidNumber(row.Profit)) errors.push('Invalid Profit');
  
  // Validate date
  const orderDate = parseDate(row['Order Date']);
  if (!orderDate) errors.push('Invalid Order Date');
  
  if (errors.length > 0) {
    return { valid: false, data: null, errors };
  }
  
  const cleanedRow = {
    'Order ID': parseInteger(row['Order ID']),
    'Order Date': orderDate,
    'Customer Name': row['Customer Name'].trim(),
    Region: row.Region.trim(),
    City: row.City.trim(),
    Category: row.Category.trim(),
    'Sub-Category': row['Sub-Category'].trim(),
    'Product Name': row['Product Name'].trim(),
    Quantity: parseInteger(row.Quantity),
    'Unit Price': parseNumber(row['Unit Price']),
    Discount: parseInteger(row.Discount),
    Sales: parseNumber(row.Sales),
    Profit: parseNumber(row.Profit),
    'Payment Mode': row['Payment Mode'].trim()
  };
  
  return { valid: true, data: cleanedRow, errors };
}

// Clean Customer Orders Data (CSV 3)
function cleanCustomerOrdersData(row) {
  const errors = [];
  
  // Required fields validation
  const requiredFields = [
    'customer_id', 'gender', 'age', 'city', 'signup_date', 'order_id',
    'order_date', 'restaurant_name', 'dish_name', 'category', 'quantity',
    'price', 'payment_method', 'order_frequency', 'last_order_date',
    'loyalty_points', 'churned', 'rating', 'rating_date', 'delivery_status'
  ];
  
  for (const field of requiredFields) {
    if (!row[field] || String(row[field]).trim() === '') {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  // Validate numeric fields
  if (!isValidInteger(row.quantity)) errors.push('Invalid quantity');
  if (!isValidNumber(row.price)) errors.push('Invalid price');
  if (!isValidInteger(row.order_frequency)) errors.push('Invalid order_frequency');
  if (!isValidInteger(row.loyalty_points)) errors.push('Invalid loyalty_points');
  if (!isValidInteger(row.rating)) errors.push('Invalid rating');
  
  if (errors.length > 0) {
    return { valid: false, data: null, errors };
  }
  
  const cleanedRow = {
    customer_id: row.customer_id.trim(),
    gender: row.gender.trim(),
    age: row.age.trim(),
    city: row.city.trim(),
    signup_date: row.signup_date.trim(),
    order_id: row.order_id.trim(),
    order_date: row.order_date.trim(),
    restaurant_name: row.restaurant_name.trim(),
    dish_name: row.dish_name.trim(),
    category: row.category.trim(),
    quantity: parseInteger(row.quantity),
    price: parseNumber(row.price),
    payment_method: row.payment_method.trim(),
    order_frequency: parseInteger(row.order_frequency),
    last_order_date: row.last_order_date.trim(),
    loyalty_points: parseInteger(row.loyalty_points),
    churned: row.churned.trim(),
    rating: parseInteger(row.rating),
    rating_date: row.rating_date.trim(),
    delivery_status: row.delivery_status.trim()
  };
  
  return { valid: true, data: cleanedRow, errors };
}

// Clean Property Data (CSV 4)
function cleanPropertyData(row) {
  const errors = [];
  
  // Required fields validation
  const requiredFields = [
    'property_id', 'country', 'city', 'property_type', 'furnishing_status',
    'property_size_sqft', 'price', 'constructed_year', 'previous_owners',
    'rooms', 'bathrooms', 'garage', 'garden', 'crime_cases_reported',
    'legal_cases_on_property', 'customer_salary', 'loan_amount',
    'loan_tenure_years', 'monthly_expenses', 'down_payment',
    'emi_to_income_ratio', 'satisfaction_score', 'neighbourhood_rating',
    'connectivity_score', 'decision'
  ];
  
  for (const field of requiredFields) {
    if (row[field] === null || row[field] === undefined || String(row[field]).trim() === '') {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  // Validate integer fields
  const integerFields = [
    'property_id', 'property_size_sqft', 'price', 'constructed_year',
    'previous_owners', 'rooms', 'bathrooms', 'garage', 'garden',
    'crime_cases_reported', 'legal_cases_on_property', 'customer_salary',
    'loan_amount', 'loan_tenure_years', 'monthly_expenses', 'down_payment',
    'satisfaction_score', 'neighbourhood_rating', 'connectivity_score', 'decision'
  ];
  
  for (const field of integerFields) {
    if (!isValidInteger(row[field])) {
      errors.push(`Invalid ${field}`);
    }
  }
  
  // Validate decimal field
  if (!isValidNumber(row.emi_to_income_ratio)) {
    errors.push('Invalid emi_to_income_ratio');
  }
  
  if (errors.length > 0) {
    return { valid: false, data: null, errors };
  }
  
  const cleanedRow = {
    property_id: parseInteger(row.property_id),
    country: row.country.trim(),
    city: row.city.trim(),
    property_type: row.property_type.trim(),
    furnishing_status: row.furnishing_status.trim(),
    property_size_sqft: parseInteger(row.property_size_sqft),
    price: parseInteger(row.price),
    constructed_year: parseInteger(row.constructed_year),
    previous_owners: parseInteger(row.previous_owners),
    rooms: parseInteger(row.rooms),
    bathrooms: parseInteger(row.bathrooms),
    garage: parseInteger(row.garage),
    garden: parseInteger(row.garden),
    crime_cases_reported: parseInteger(row.crime_cases_reported),
    legal_cases_on_property: parseInteger(row.legal_cases_on_property),
    customer_salary: parseInteger(row.customer_salary),
    loan_amount: parseInteger(row.loan_amount),
    loan_tenure_years: parseInteger(row.loan_tenure_years),
    monthly_expenses: parseInteger(row.monthly_expenses),
    down_payment: parseInteger(row.down_payment),
    emi_to_income_ratio: parseNumber(row.emi_to_income_ratio),
    satisfaction_score: parseInteger(row.satisfaction_score),
    neighbourhood_rating: parseInteger(row.neighbourhood_rating),
    connectivity_score: parseInteger(row.connectivity_score),
    decision: parseInteger(row.decision)
  };
  
  return { valid: true, data: cleanedRow, errors };
}

// Process CSV file
async function processCSV(csvConfig) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Processing: ${csvConfig.tableName}`);
  console.log(`${'='.repeat(60)}`);
  
  try {
    // Fetch CSV data
    console.log('Fetching CSV data...');
    const csvData = await fetchCSV(csvConfig.url);
    
    // Parse CSV
    const parsed = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim()
    });
    
    console.log(`Total rows in CSV: ${parsed.data.length}`);
    
    // Clean data based on type
    let cleaningFunction;
    switch (csvConfig.type) {
      case 'medical':
        cleaningFunction = cleanMedicalData;
        break;
      case 'sales':
        cleaningFunction = cleanSalesData;
        break;
      case 'orders':
        cleaningFunction = cleanCustomerOrdersData;
        break;
      case 'property':
        cleaningFunction = cleanPropertyData;
        break;
      default:
        throw new Error('Unknown CSV type');
    }
    
    const validRows = [];
    const invalidRows = [];
    
    parsed.data.forEach((row, index) => {
      const result = cleaningFunction(row);
      if (result.valid) {
        validRows.push(result.data);
      } else {
        invalidRows.push({
          rowNumber: index + 2, // +2 for header and 0-index
          errors: result.errors
        });
      }
    });
    
    console.log(`\nCleaning Summary:`);
    console.log(`  Valid rows: ${validRows.length}`);
    console.log(`  Invalid rows: ${invalidRows.length}`);
    
    if (invalidRows.length > 0) {
      console.log(`\nInvalid Rows Details (first 10):`);
      invalidRows.slice(0, 10).forEach(invalid => {
        console.log(`  Row ${invalid.rowNumber}: ${invalid.errors.join(', ')}`);
      });
    }
    
    // Insert valid rows into Supabase
    if (validRows.length > 0) {
      console.log(`\nInserting ${validRows.length} rows into ${csvConfig.tableName}...`);
      
      // Insert in batches of 100
      const batchSize = 100;
      let insertedCount = 0;
      
      for (let i = 0; i < validRows.length; i += batchSize) {
        const batch = validRows.slice(i, i + batchSize);
        const { data, error } = await supabase
          .from(csvConfig.tableName)
          .insert(batch);
        
        if (error) {
          console.error(`Error inserting batch ${i / batchSize + 1}:`, error);
        } else {
          insertedCount += batch.length;
          console.log(`  Inserted batch ${i / batchSize + 1}: ${batch.length} rows`);
        }
      }
      
      console.log(`\nTotal rows inserted: ${insertedCount}`);
    }
    
    console.log(`\nCompleted processing: ${csvConfig.tableName}`);
    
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

// Run the script
main().catch(console.error);