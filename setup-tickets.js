#!/usr/bin/env node

/**
 * Ticket System Setup Script
 * 
 * This script helps set up the comprehensive ticket system for the Lokus Discord Bot.
 * It can be run independently to check configuration and setup.
 */

const fs = require('fs');
const path = require('path');

console.log('🎫 Lokus Discord Bot - Ticket System Setup');
console.log('==========================================\n');

// Check if required files exist
const requiredFiles = [
  'src/commands/tickets/ticket-main.ts',
  'src/commands/tickets/ticket-create.ts',
  'src/commands/tickets/ticket-manage.ts',
  'src/commands/tickets/ticket-panel.ts',
  'src/services/ticketService.ts',
  'src/utils/ticketUtils.ts'
];

console.log('📁 Checking ticket system files...');

let allFilesExist = true;
requiredFiles.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    console.log(`   ✅ ${file}`);
  } else {
    console.log(`   ❌ ${file} - MISSING`);
    allFilesExist = false;
  }
});

if (!allFilesExist) {
  console.log('\n❌ Some ticket system files are missing. Please ensure all files have been created.');
  process.exit(1);
}

// Check package.json for required dependencies
console.log('\n📦 Checking dependencies...');
const packageJsonPath = path.join(__dirname, 'package.json');

if (fs.existsSync(packageJsonPath)) {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const requiredDeps = ['discord.js', 'sqlite3', 'uuid', 'winston'];
  
  let allDepsExist = true;
  requiredDeps.forEach(dep => {
    if (packageJson.dependencies && packageJson.dependencies[dep]) {
      console.log(`   ✅ ${dep} v${packageJson.dependencies[dep]}`);
    } else {
      console.log(`   ❌ ${dep} - MISSING`);
      allDepsExist = false;
    }
  });

  if (!allDepsExist) {
    console.log('\n❌ Some required dependencies are missing.');
    console.log('   Run: npm install discord.js sqlite3 uuid winston');
    process.exit(1);
  }
} else {
  console.log('   ❌ package.json not found');
  process.exit(1);
}

// Check TypeScript configuration
console.log('\n🔧 Checking TypeScript configuration...');
const tsconfigPath = path.join(__dirname, 'tsconfig.json');

if (fs.existsSync(tsconfigPath)) {
  console.log('   ✅ tsconfig.json found');
  
  try {
    const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf8'));
    if (tsconfig.compilerOptions && tsconfig.compilerOptions.target) {
      console.log(`   ✅ TypeScript target: ${tsconfig.compilerOptions.target}`);
    }
  } catch (error) {
    console.log('   ⚠️  Could not parse tsconfig.json');
  }
} else {
  console.log('   ❌ tsconfig.json not found');
}

// Check if data directory exists for SQLite
console.log('\n💾 Checking database setup...');
const dataDir = path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  console.log('   📁 Creating data directory...');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    console.log('   ✅ Data directory created');
  } catch (error) {
    console.log('   ❌ Failed to create data directory:', error.message);
  }
} else {
  console.log('   ✅ Data directory exists');
}

// Check environment variables
console.log('\n🔐 Environment Variables...');
const envFile = path.join(__dirname, '.env');

if (fs.existsSync(envFile)) {
  console.log('   ✅ .env file found');
  
  const envContent = fs.readFileSync(envFile, 'utf8');
  const requiredEnvVars = ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID'];
  
  requiredEnvVars.forEach(envVar => {
    if (envContent.includes(`${envVar}=`)) {
      console.log(`   ✅ ${envVar} configured`);
    } else {
      console.log(`   ⚠️  ${envVar} not found in .env`);
    }
  });
} else {
  console.log('   ⚠️  .env file not found');
  console.log('   Create a .env file with the following variables:');
  console.log('   - DISCORD_TOKEN=your_bot_token');
  console.log('   - CLIENT_ID=your_client_id');
  console.log('   - GUILD_ID=your_guild_id');
}

console.log('\n🎯 Ticket System Commands');
console.log('==========================');
console.log('Once your bot is running, use these commands to set up tickets:');
console.log('');
console.log('1. Create a ticket panel:');
console.log('   /ticket admin panel');
console.log('');
console.log('2. View configuration:');
console.log('   /ticket admin config');
console.log('');
console.log('3. Check statistics:');
console.log('   /ticket admin stats');
console.log('');
console.log('4. Create a test ticket:');
console.log('   /ticket create new category:bug title:"Test ticket" priority:medium');

console.log('\n📚 Documentation');
console.log('================');
console.log('Complete documentation is available in:');
console.log('- TICKET_SYSTEM_GUIDE.md - Comprehensive usage guide');
console.log('- Individual file comments - Technical documentation');

console.log('\n✨ Setup Complete!');
console.log('==================');
console.log('The ticket system is ready to use. Start your bot with:');
console.log('npm run dev');
console.log('');
console.log('For support, create a ticket using the system itself! 🎫');

// Create a simple test script
const testScript = `
// Quick test to verify ticket system imports
const { TicketService } = require('./dist/services/ticketService');
const { TicketUtils } = require('./dist/utils/ticketUtils');

console.log('✅ Ticket system modules loaded successfully');
console.log('🎫 TicketService:', typeof TicketService);
console.log('🛠️ TicketUtils:', typeof TicketUtils);
`;

fs.writeFileSync(path.join(__dirname, 'test-tickets.js'), testScript);
console.log('📝 Test script created: test-tickets.js');
console.log('   Run: node test-tickets.js (after building with npm run build)');