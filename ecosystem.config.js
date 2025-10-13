module.exports = {
  apps: [{
    name: 'midland-backend',
    script: 'src/index.js',
    cwd: '/var/www/midland-backend',
    instances: 1,
    exec_mode: 'fork',
    
    // Environment variables
    env: {
      NODE_ENV: 'development',
      PORT: 4000
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 4000
    },

    // PM2 configuration
    watch: false,
    max_memory_restart: '1G',
    
    // Logging
    log_file: '/var/www/midland-backend/logs/combined.log',
    out_file: '/var/www/midland-backend/logs/out.log',
    error_file: '/var/www/midland-backend/logs/error.log',
    log_date_format: 'YYYY-MM-DD HH:mm Z',
    
    // Auto restart configuration
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s',
    
    // Graceful shutdown
    kill_timeout: 5000
  }]
};