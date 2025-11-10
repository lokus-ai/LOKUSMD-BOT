/**
 * LOKUSMD Dashboard Charts
 * Chart.js configuration and data loading
 */

let growthChart = null;
let activityChart = null;

// Chart colors
const chartColors = {
    primary: '#6C5CE7',
    secondary: '#A29BFE',
    success: '#00b894',
    warning: '#fdcb6e',
    danger: '#d63031',
    info: '#74b9ff',
};

// Initialize charts when dashboard loads
document.addEventListener('DOMContentLoaded', () => {
    // Wait a bit for the DOM to be fully ready
    setTimeout(() => {
        initializeCharts();
        loadChartData();
    }, 1000);
});

/**
 * Initialize all charts
 */
function initializeCharts() {
    initializeGrowthChart();
    initializeActivityChart();
}

/**
 * Initialize growth chart
 */
function initializeGrowthChart() {
    const canvas = document.getElementById('growthChart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    growthChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'New Members',
                    data: [],
                    borderColor: chartColors.primary,
                    backgroundColor: chartColors.primary + '20',
                    tension: 0.4,
                    fill: true,
                },
                {
                    label: 'Active Members',
                    data: [],
                    borderColor: chartColors.success,
                    backgroundColor: chartColors.success + '20',
                    tension: 0.4,
                    fill: true,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#9CA3AF',
                        usePointStyle: true,
                        padding: 15,
                    }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: '#1E272E',
                    titleColor: '#fff',
                    bodyColor: '#9CA3AF',
                    borderColor: '#6C5CE7',
                    borderWidth: 1,
                    padding: 12,
                    displayColors: true,
                }
            },
            scales: {
                x: {
                    grid: {
                        color: '#374151',
                        drawBorder: false,
                    },
                    ticks: {
                        color: '#9CA3AF',
                    }
                },
                y: {
                    grid: {
                        color: '#374151',
                        drawBorder: false,
                    },
                    ticks: {
                        color: '#9CA3AF',
                    },
                    beginAtZero: true,
                }
            },
            interaction: {
                mode: 'nearest',
                axis: 'x',
                intersect: false
            }
        }
    });
}

/**
 * Initialize activity chart
 */
function initializeActivityChart() {
    const canvas = document.getElementById('activityChart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    activityChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Messages',
                    data: [],
                    backgroundColor: chartColors.primary + '80',
                    borderColor: chartColors.primary,
                    borderWidth: 1,
                },
                {
                    label: 'Tickets',
                    data: [],
                    backgroundColor: chartColors.warning + '80',
                    borderColor: chartColors.warning,
                    borderWidth: 1,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#9CA3AF',
                        usePointStyle: true,
                        padding: 15,
                    }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: '#1E272E',
                    titleColor: '#fff',
                    bodyColor: '#9CA3AF',
                    borderColor: '#6C5CE7',
                    borderWidth: 1,
                    padding: 12,
                }
            },
            scales: {
                x: {
                    grid: {
                        color: '#374151',
                        drawBorder: false,
                    },
                    ticks: {
                        color: '#9CA3AF',
                    }
                },
                y: {
                    grid: {
                        color: '#374151',
                        drawBorder: false,
                    },
                    ticks: {
                        color: '#9CA3AF',
                    },
                    beginAtZero: true,
                }
            }
        }
    });
}

/**
 * Load chart data from API
 */
async function loadChartData() {
    try {
        // Load growth data
        const growthData = await apiRequest('/analytics/growth?days=30');
        updateGrowthChart(growthData.data);

        // Load activity data
        const activityData = await apiRequest('/analytics/growth?days=7');
        updateActivityChart(activityData.data);
    } catch (error) {
        console.error('Failed to load chart data:', error);
    }
}

/**
 * Update growth chart
 */
function updateGrowthChart(data) {
    if (!growthChart || !data.data_points) return;

    const labels = data.data_points.map(point => {
        const date = new Date(point.date);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });

    const newUsers = data.data_points.map(point => point.new_users || 0);
    const returningUsers = data.data_points.map(point => point.returning_users || 0);

    growthChart.data.labels = labels;
    growthChart.data.datasets[0].data = newUsers;
    growthChart.data.datasets[1].data = returningUsers;
    growthChart.update();
}

/**
 * Update activity chart
 */
function updateActivityChart(data) {
    if (!activityChart || !data.data_points) return;

    const labels = data.data_points.map(point => {
        const date = new Date(point.date);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });

    const messages = data.data_points.map(point => point.total_messages || 0);
    const tickets = data.data_points.map(point => point.tickets_created || 0);

    activityChart.data.labels = labels;
    activityChart.data.datasets[0].data = messages;
    activityChart.data.datasets[1].data = tickets;
    activityChart.update();
}

/**
 * Create doughnut chart
 */
function createDoughnutChart(canvasId, data, labels) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const ctx = canvas.getContext('2d');

    return new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: [
                    chartColors.primary,
                    chartColors.success,
                    chartColors.warning,
                    chartColors.danger,
                    chartColors.info,
                ],
                borderWidth: 0,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: {
                        color: '#9CA3AF',
                        padding: 15,
                        usePointStyle: true,
                    }
                },
                tooltip: {
                    backgroundColor: '#1E272E',
                    titleColor: '#fff',
                    bodyColor: '#9CA3AF',
                    borderColor: '#6C5CE7',
                    borderWidth: 1,
                    padding: 12,
                }
            },
            cutout: '70%',
        }
    });
}

/**
 * Create horizontal bar chart
 */
function createHorizontalBarChart(canvasId, data, labels, label) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const ctx = canvas.getContext('2d');

    return new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: chartColors.primary + '80',
                borderColor: chartColors.primary,
                borderWidth: 1,
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false,
                },
                tooltip: {
                    backgroundColor: '#1E272E',
                    titleColor: '#fff',
                    bodyColor: '#9CA3AF',
                    borderColor: '#6C5CE7',
                    borderWidth: 1,
                    padding: 12,
                }
            },
            scales: {
                x: {
                    grid: {
                        color: '#374151',
                        drawBorder: false,
                    },
                    ticks: {
                        color: '#9CA3AF',
                    },
                    beginAtZero: true,
                },
                y: {
                    grid: {
                        display: false,
                    },
                    ticks: {
                        color: '#9CA3AF',
                    }
                }
            }
        }
    });
}

/**
 * Refresh chart data
 */
async function refreshCharts() {
    await loadChartData();
}

// Auto-refresh charts every 5 minutes
setInterval(refreshCharts, 5 * 60 * 1000);
