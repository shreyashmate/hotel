// Admin Panel JavaScript for Kanak Executive

let currentBookingId = null;
let maintenanceDates = [];

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);
}

// Check authentication on load
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadDashboard();
    loadRoomSettings();

    const today = new Date().toISOString().split('T')[0];
    const advCheckIn = document.getElementById('advCheckIn');
    const advCheckOut = document.getElementById('advCheckOut');

    if (advCheckIn && advCheckOut) {
        advCheckIn.min = today;
        advCheckOut.min = today;
        advCheckIn.value = today;
        advCheckOut.value = today;

        advCheckIn.addEventListener('change', () => {
            advCheckOut.min = advCheckIn.value || today;
            if (advCheckOut.value && advCheckOut.value < advCheckIn.value) {
                advCheckOut.value = advCheckIn.value;
            }
        });
    }
});

// Check if admin is logged in
async function checkAuth() {
    try {
        const response = await fetch('/api/admin/session');
        const data = await response.json();

        if (!data.loggedIn) {
            window.location.href = '/login';
        } else {
            document.getElementById('adminName').textContent = `Welcome, ${data.username}`;
        }
    } catch (error) {
        window.location.href = '/login';
    }
}

// Show section
function showSection(section, clickEvent) {
    // Hide all sections
    document.querySelectorAll('.main-content > section').forEach(sec => {
        sec.classList.add('hidden');
    });

    // Show selected section
    document.getElementById(section + 'Section').classList.remove('hidden');

    // Update sidebar active state
    document.querySelectorAll('.sidebar-nav a').forEach(link => {
        link.classList.remove('active');
    });
    const clickedLink = clickEvent && clickEvent.target ? clickEvent.target.closest('a') : null;
    if (clickedLink) {
        clickedLink.classList.add('active');
    } else {
        const activeLink = document.querySelector(`.sidebar-nav a[onclick*="showSection('${section}'"]`);
        if (activeLink) activeLink.classList.add('active');
    }

    // Load section data
    if (section === 'dashboard') loadDashboard();
    if (section === 'bookings') loadAllBookings();
    if (section === 'rooms') loadRoomSettings();
    if (section === 'availableRooms') loadAvailableRooms();
    if (section === 'reports') loadReports();
}

// Load dashboard data
async function loadDashboard() {
    try {
        const [statsRes, bookingsRes] = await Promise.all([
            fetch('/api/admin/stats'),
            fetch('/api/bookings')
        ]);

        const stats = await statsRes.json();
        const bookings = await bookingsRes.json();

        // Update stats
        document.getElementById('acAvailable').textContent = stats.availableAC;
        document.getElementById('nonAcAvailable').textContent = stats.availableNonAC;
        document.getElementById('todayBookings').textContent = stats.todayBookings;
        document.getElementById('monthBookings').textContent = stats.monthBookings;
        document.getElementById('totalBookings').textContent = stats.totalBookings;

        // Update room sections
        document.getElementById('dashAcAvailable').textContent = stats.availableAC;
        document.getElementById('dashNonAcAvailable').textContent = stats.availableNonAC;

        // Show recent bookings (last 5)
        const recentBookings = bookings.slice(0, 5);
        const tbody = document.getElementById('recentBookings');

        if (recentBookings.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center;">No bookings yet</td></tr>';
        } else {
            tbody.innerHTML = recentBookings.map(booking => `
                <tr>
                    <td><strong>${booking.id}</strong></td>
                    <td>${booking.guestName}</td>
                    <td>${booking.roomType === 'AC' ? '?? A/C' : '??? Non A/C'}</td>
                    <td>${formatDate(booking.checkIn)}</td>
                    <td>${formatDate(booking.checkOut)}</td>
                    <td><span class="badge badge-${booking.status}">${booking.status}</span></td>
                </tr>
            `).join('');
        }
    } catch (error) {
        showToast('Error loading dashboard data', 'error');
    }
}

// Load all bookings
async function loadAllBookings() {
    try {
        const response = await fetch('/api/bookings');
        const bookings = await response.json();

        // Apply filters
        const filteredBookings = applyFilters(bookings);

        const tbody = document.getElementById('allBookings');

        if (filteredBookings.length === 0) {
            tbody.innerHTML = '<tr><td colspan="11" style="text-align: center;">No bookings found</td></tr>';
        } else {
            tbody.innerHTML = filteredBookings.map(booking => `
                <tr>
                    <td><strong>${booking.id}</strong></td>
                    <td>${booking.guestName}</td>
                    <td>${booking.mobile}</td>
                    <td>${booking.roomType === 'AC' ? '?? A/C' : '??? Non A/C'}</td>
                    <td>${formatDate(booking.checkIn)}</td>
                    <td>${formatDate(booking.checkOut)}</td>
                    <td>${booking.guests}</td>
                    <td>${formatCurrency(booking.roomPrice)} / night</td>
                    <td>${formatCurrency(booking.totalAmount)}</td>
                    <td><span class="badge badge-${booking.status}">${booking.status}</span></td>
                    <td>
                        <button class="action-btn view" onclick="viewBooking('${booking.id}')">View</button>
                        ${booking.status === 'confirmed'
                            ? `<button class="action-btn cancel" onclick="cancelBookingById('${booking.id}')">Cancel</button>`
                            : ''}
                    </td>
                </tr>
            `).join('');
        }
    } catch (error) {
        showToast('Error loading bookings', 'error');
    }
}

// Apply filters to bookings
function applyFilters(bookings) {
    const roomType = document.getElementById('filterRoomType').value;
    const status = document.getElementById('filterStatus').value;
    const date = document.getElementById('filterDate').value;

    return bookings.filter(booking => {
        if (roomType !== 'all' && booking.roomType !== roomType) return false;
        if (status !== 'all' && booking.status !== status) return false;
        if (date && booking.checkIn !== date) return false;
        return true;
    });
}

// Filter bookings
function filterBookings() {
    loadAllBookings();
}

// View booking details
async function viewBooking(id) {
    try {
        const response = await fetch('/api/bookings');
        const bookings = await response.json();
        const booking = bookings.find(b => b.id === id);

        if (booking) {
            currentBookingId = id;
            const details = document.getElementById('bookingDetails');
            details.innerHTML = `
                <div class="booking-summary">
                    <div class="summary-item">
                        <span class="summary-label">Booking ID:</span>
                        <span class="summary-value">${booking.id}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Guest Name:</span>
                        <span class="summary-value">${booking.guestName}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Mobile:</span>
                        <span class="summary-value">${booking.mobile}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Room Type:</span>
                        <span class="summary-value">${booking.roomType === 'AC' ? '?? A/C Deluxe' : '??? Non A/C Deluxe'}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Check-in:</span>
                        <span class="summary-value">${formatDate(booking.checkIn)}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Check-out:</span>
                        <span class="summary-value">${formatDate(booking.checkOut)}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Guests:</span>
                        <span class="summary-value">${booking.guests}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Rooms Required:</span>
                        <span class="summary-value">${booking.roomsRequested || 1}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Room Price:</span>
                        <span class="summary-value">${formatCurrency(booking.roomPrice)} / night</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Total Amount:</span>
                        <span class="summary-value">${formatCurrency(booking.totalAmount)}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Status:</span>
                        <span class="summary-value badge badge-${booking.status}">${booking.status}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Booked On:</span>
                        <span class="summary-value">${formatDateTime(booking.createdAt)}</span>
                    </div>
                </div>
            `;
            document.getElementById('bookingModal').style.display = 'flex';
        }
    } catch (error) {
        showToast('Error loading booking details', 'error');
    }
}

// Close booking modal
function closeBookingModal() {
    document.getElementById('bookingModal').style.display = 'none';
    currentBookingId = null;
}

// Confirm booking
async function confirmBooking() {
    if (!currentBookingId) return;

    try {
        const response = await fetch(`/api/bookings/${currentBookingId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'confirmed' })
        });

        const data = await response.json();

        if (data.success) {
            showToast('Booking confirmed successfully', 'success');
            closeBookingModal();
            loadAllBookings();
            loadDashboard();
        } else {
            showToast(data.error || 'Error confirming booking', 'error');
        }
    } catch (error) {
        showToast('Error confirming booking', 'error');
    }
}

// Cancel booking
async function cancelBooking() {
    if (!currentBookingId) return;

    try {
        const response = await fetch(`/api/bookings/${currentBookingId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'cancelled' })
        });

        const data = await response.json();

        if (data.success) {
            showToast('Booking cancelled', 'info');
            closeBookingModal();
            loadAllBookings();
            loadDashboard();
        } else {
            showToast(data.error || 'Error cancelling booking', 'error');
        }
    } catch (error) {
        showToast('Error cancelling booking', 'error');
    }
}

// Cancel booking by ID (from table)
async function cancelBookingById(id) {
    if (confirm('Are you sure you want to cancel this booking?')) {
        try {
            const response = await fetch(`/api/bookings/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'cancelled' })
            });

            const data = await response.json();

            if (data.success) {
                showToast('Booking cancelled', 'info');
                loadAllBookings();
                loadDashboard();
            } else {
                showToast(data.error || 'Error cancelling booking', 'error');
            }
        } catch (error) {
            showToast('Error cancelling booking', 'error');
        }
    }
}

// Load room settings
async function loadRoomSettings() {
    try {
        const response = await fetch('/api/rooms/settings');
        const settings = await response.json();

        document.getElementById('acRoomsCount').value = settings.acRooms;
        document.getElementById('nonAcRoomsCount').value = settings.nonAcRooms;
        maintenanceDates = settings.maintenanceDates || [];
        renderMaintenanceDates();
        loadDashboard();
    } catch (error) {
        showToast('Error loading room settings', 'error');
    }
}

// Load available rooms section data
async function loadAvailableRooms() {
    try {
        const response = await fetch('/api/admin/stats');
        const stats = await response.json();

        document.getElementById('availableRoomsAc').textContent = stats.availableAC;
        document.getElementById('availableRoomsNonAc').textContent = stats.availableNonAC;
    } catch (error) {
        showToast('Error loading available rooms', 'error');
    }
}

// Advanced availability checker
async function checkAdvancedAvailability() {
    const roomType = document.getElementById('advRoomType').value;
    const checkIn = document.getElementById('advCheckIn').value;
    const checkOut = document.getElementById('advCheckOut').value;
    const resultCard = document.getElementById('advancedAvailabilityResult');

    if (!roomType || !checkIn || !checkOut) {
        showToast('Please select room type and dates', 'error');
        return;
    }

    if (new Date(checkOut) < new Date(checkIn)) {
        showToast('Check-out date cannot be before check-in date', 'error');
        return;
    }

    try {
        const response = await fetch('/api/availability', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomType, checkIn, checkOut })
        });
        const data = await response.json();

        if (!response.ok) {
            showToast(data.error || 'Error checking availability', 'error');
            return;
        }

        resultCard.classList.remove('hidden');
        document.getElementById('advStatusValue').textContent = data.available ? 'Available' : 'Not Available';
        document.getElementById('advRoomsValue').textContent = `${Math.max(data.total - data.booked, 0)} of ${data.total}`;
    } catch (error) {
        showToast('Error checking availability', 'error');
    }
}

// Update room settings
async function updateRoomSettings() {
    const acRooms = document.getElementById('acRoomsCount').value;
    const nonAcRooms = document.getElementById('nonAcRoomsCount').value;

    try {
        const response = await fetch('/api/rooms/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                acRooms: parseInt(acRooms),
                nonAcRooms: parseInt(nonAcRooms),
                maintenanceDates
            })
        });

        const data = await response.json();

        if (data.success) {
            showToast('Room settings updated successfully', 'success');
        } else {
            showToast(data.error || 'Error updating settings', 'error');
        }
    } catch (error) {
        showToast('Error updating settings', 'error');
    }
}

// Add maintenance date
function addMaintenanceDate() {
    const dateInput = document.getElementById('maintenanceDate');
    const date = dateInput.value;

    if (!date) {
        showToast('Please select a date', 'error');
        return;
    }

    if (!maintenanceDates.includes(date)) {
        maintenanceDates.push(date);
        renderMaintenanceDates();
        dateInput.value = '';
        showToast('Maintenance date added', 'success');
    } else {
        showToast('Date already in maintenance list', 'error');
    }
}

// Remove maintenance date
function removeMaintenanceDate(date) {
    maintenanceDates = maintenanceDates.filter(d => d !== date);
    renderMaintenanceDates();
    showToast('Maintenance date removed', 'info');
}

// Render maintenance dates
function renderMaintenanceDates() {
    const container = document.getElementById('maintenanceTags');

    if (maintenanceDates.length === 0) {
        container.innerHTML = '<span style="color: var(--text-light);">No maintenance dates set</span>';
    } else {
        container.innerHTML = maintenanceDates.map(date => `
            <span class="date-tag">
                ${formatDate(date)}
                <span class="remove" onclick="removeMaintenanceDate('${date}')">&times;</span>
            </span>
        `).join('');
    }
}

// Load reports
async function loadReports() {
    try {
        const response = await fetch('/api/bookings');
        const bookings = await response.json();

        const confirmed = bookings.filter(b => b.status === 'confirmed');
        const acBookings = confirmed.filter(b => b.roomType === 'AC');
        const nonAcBookings = confirmed.filter(b => b.roomType === 'Non-AC');
        const cancelled = bookings.filter(b => b.status === 'cancelled');

        const today = new Date().toISOString().split('T')[0];
        const todayBookings = confirmed.filter(b => b.checkIn === today);

        document.getElementById('reportTotalBookings').textContent = confirmed.length;
        document.getElementById('reportAcBookings').textContent = acBookings.length;
        document.getElementById('reportNonAcBookings').textContent = nonAcBookings.length;
        document.getElementById('reportTodayBookings').textContent = todayBookings.length;
        document.getElementById('reportCancelledBookings').textContent = cancelled.length;

        // Sort bookings by created date descending
        const sortedBookings = [...bookings].sort((a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
        );

        const tbody = document.getElementById('bookingHistory');

        if (sortedBookings.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center;">No booking history</td></tr>';
        } else {
            tbody.innerHTML = sortedBookings.map(booking => `
                <tr>
                    <td><strong>${booking.id}</strong></td>
                    <td>${booking.guestName}</td>
                    <td>${booking.roomType === 'AC' ? '?? A/C' : '??? Non A/C'}</td>
                    <td>${formatDate(booking.checkIn)}</td>
                    <td>${formatDate(booking.checkOut)}</td>
                    <td>${formatCurrency(booking.totalAmount)}</td>
                    <td><span class="badge badge-${booking.status}">${booking.status}</span></td>
                    <td>${formatDateTime(booking.createdAt)}</td>
                </tr>
            `).join('');
        }
    } catch (error) {
        showToast('Error loading reports', 'error');
    }
}

// Logout
async function logout() {
    try {
        await fetch('/api/admin/logout', { method: 'POST' });
        window.location.href = '/login';
    } catch (error) {
        window.location.href = '/login';
    }
}

// Format date for display
function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}

// Format date time for display
function formatDateTime(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Show toast notification
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 4000);
}

// Close modal on outside click
window.onclick = function(event) {
    const modal = document.getElementById('bookingModal');
    if (event.target === modal) {
        closeBookingModal();
    }
};
