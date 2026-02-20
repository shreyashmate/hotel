// Frontend JavaScript for Kanak Executive Booking System
const ROOM_PRICES = {
    AC: 1499,
    'Non-AC': 999
};

// Initialize date fields
document.addEventListener('DOMContentLoaded', () => {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('checkIn').min = today;
    document.getElementById('checkOut').min = today;
    const roomsRequestedSelect = document.getElementById('roomsRequested');

    if (roomsRequestedSelect) {
        for (let i = 1; i <= 50; i++) {
            const option = document.createElement('option');
            option.value = String(i);
            option.textContent = `${i} Room${i > 1 ? 's' : ''}`;
            roomsRequestedSelect.appendChild(option);
        }
    }

    // Check availability on date/room type change
    const checkInInput = document.getElementById('checkIn');
    const checkOutInput = document.getElementById('checkOut');
    const roomTypeSelect = document.getElementById('roomType');

    [checkInInput, checkOutInput, roomTypeSelect].forEach(input => {
        input.addEventListener('change', checkAvailability);
    });

    [roomTypeSelect, checkInInput, checkOutInput, roomsRequestedSelect].forEach(input => {
        input.addEventListener('change', updatePriceSummary);
    });

    updatePriceSummary();
});

// Select room type from room cards
function selectRoom(roomType) {
    document.getElementById('roomType').value = roomType;
    updatePriceSummary();
    checkAvailability();
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(amount);
}

function getNights(checkIn, checkOut) {
    if (!checkIn || !checkOut) return 0;
    const diffMs = new Date(checkOut) - new Date(checkIn);
    if (diffMs <= 0) return 0;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function updatePriceSummary() {
    const roomType = document.getElementById('roomType').value;
    const checkIn = document.getElementById('checkIn').value;
    const checkOut = document.getElementById('checkOut').value;
    const roomsRequested = parseInt(document.getElementById('roomsRequested').value || '1', 10);
    const roomPriceField = document.getElementById('roomPrice');
    const totalPriceField = document.getElementById('totalPrice');

    const pricePerNight = ROOM_PRICES[roomType];
    if (!pricePerNight) {
        roomPriceField.value = 'Select room type';
        totalPriceField.value = 'Select room and dates';
        return;
    }

    roomPriceField.value = formatCurrency(pricePerNight);
    const nights = getNights(checkIn, checkOut);
    if (nights > 0) {
        const total = pricePerNight * nights;
        totalPriceField.value = `${formatCurrency(total)} (${nights} night${nights > 1 ? 's' : ''} x ${roomsRequested} room${roomsRequested > 1 ? 's' : ''})`;
    } else {
        totalPriceField.value = 'Select valid dates';
    }
}

// Check room availability
async function checkAvailability() {
    const roomType = document.getElementById('roomType').value;
    const checkIn = document.getElementById('checkIn').value;
    const checkOut = document.getElementById('checkOut').value;
    const statusDiv = document.getElementById('availabilityStatus');
    const loading = document.getElementById('loading');

    if (!roomType || !checkIn || !checkOut) {
        statusDiv.classList.add('hidden');
        return;
    }

    // Update check-out min date
    document.getElementById('checkOut').min = checkIn;

    // Show loading
    loading.style.display = 'block';
    statusDiv.classList.add('hidden');

    try {
        const response = await fetch('/api/availability', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomType, checkIn, checkOut })
        });

        const data = await response.json();

        loading.style.display = 'none';

        if (data.available) {
            statusDiv.classList.remove('hidden');
            document.getElementById('selectedRoomType').textContent = roomType === 'AC' ? '❄️ A/C Deluxe Room' : '🌬️ Non A/C Deluxe Room';
            document.getElementById('roomsAvailable').textContent = `${data.total - data.booked} of ${data.total} rooms available`;
            
            // Calculate stay duration
            const days = Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24));
            document.getElementById('stayDuration').textContent = `${days} night${days > 1 ? 's' : ''}`;
        } else {
            showToast(data.message || 'Rooms not available for selected dates', 'error');
        }
    } catch (error) {
        loading.style.display = 'none';
        showToast('Error checking availability', 'error');
    }
}

// Form validation
function validateForm() {
    let isValid = true;
    const fields = ['guestName', 'mobile', 'roomType', 'checkIn', 'checkOut', 'guests', 'roomsRequested'];

    fields.forEach(field => {
        const input = document.getElementById(field);
        const error = document.getElementById(field + 'Error');
        
        if (!input.value || (field === 'mobile' && !/^[0-9]{10}$/.test(input.value))) {
            input.classList.add('error');
            if (error) error.style.display = 'block';
            isValid = false;
        } else {
            input.classList.remove('error');
            if (error) error.style.display = 'none';
        }
    });

    // Check-in date validation
    const checkIn = new Date(document.getElementById('checkIn').value);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (checkIn < today) {
        document.getElementById('checkIn').classList.add('error');
        document.getElementById('checkInError').style.display = 'block';
        isValid = false;
    }

    // Check-out date validation
    const checkOut = new Date(document.getElementById('checkOut').value);
    if (checkOut <= checkIn) {
        document.getElementById('checkOut').classList.add('error');
        document.getElementById('checkOutError').style.display = 'block';
        isValid = false;
    }

    return isValid;
}

// Submit booking form
document.getElementById('bookingForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!validateForm()) {
        showToast('Please fill all required fields correctly', 'error');
        return;
    }

    const formData = {
        guestName: document.getElementById('guestName').value,
        mobile: document.getElementById('mobile').value,
        roomType: document.getElementById('roomType').value,
        checkIn: document.getElementById('checkIn').value,
        checkOut: document.getElementById('checkOut').value,
        guests: document.getElementById('guests').value,
        roomsRequested: document.getElementById('roomsRequested').value,
        roomPrice: ROOM_PRICES[document.getElementById('roomType').value] || 0
    };

    const loading = document.getElementById('loading');
    const submitBtn = document.getElementById('submitBtn');

    loading.style.display = 'block';
    submitBtn.disabled = true;

    try {
        const response = await fetch('/api/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
        });

        const data = await response.json();

        loading.style.display = 'none';
        submitBtn.disabled = false;

        if (response.ok && data.success) {
            // Show confirmation modal
            showConfirmationModal(data.booking);
        } else {
            showToast(data.error || 'Booking failed. Please try again.', 'error');
        }
    } catch (error) {
        loading.style.display = 'none';
        submitBtn.disabled = false;
        showToast('Connection error. Please try again.', 'error');
    }
});

// Show confirmation modal
function showConfirmationModal(booking) {
    const modal = document.getElementById('confirmationModal');
    const details = document.getElementById('confirmationDetails');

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
                <span class="summary-value">${booking.roomType === 'AC' ? '❄️ A/C Deluxe' : '🌬️ Non A/C Deluxe'}</span>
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
                <span class="summary-value">${formatCurrency(booking.roomPrice || 0)} / night</span>
            </div>
            <div class="summary-item">
                <span class="summary-label">Total Amount:</span>
                <span class="summary-value">${formatCurrency(booking.totalAmount || 0)}</span>
            </div>
            <div class="summary-item">
                <span class="summary-label">Status:</span>
                <span class="summary-value badge badge-confirmed">Confirmed</span>
            </div>
        </div>
    `;

    modal.style.display = 'flex';
    
    // Reset form
    document.getElementById('bookingForm').reset();
    document.getElementById('availabilityStatus').classList.add('hidden');
}

// Close modal
function closeModal() {
    document.getElementById('confirmationModal').style.display = 'none';
}

// Format date for display
function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric'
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
    const modal = document.getElementById('confirmationModal');
    if (event.target === modal) {
        closeModal();
    }
};

// Smooth scroll for navigation
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

// =====================
// Lightbox Functions
// =====================
const galleryImages = [
    { src: 'img/bkg1.jpg', caption: '🏨 Hotel Exterior' },
    { src: 'img/bkg2.jpg', caption: '🛋️ Hotel Lobby' },
    { src: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&h=800&fit=crop', caption: '❄️ A/C Deluxe Room' },
    { src: 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=1200&h=800&fit=crop', caption: '🌬️ Non A/C Deluxe Room' },
    { src: 'https://images.unsplash.com/photo-1584622050111-993a426fbf0a?w=1200&h=800&fit=crop', caption: '🚿 Clean Bathroom' },
    { src: 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=1200&h=800&fit=crop', caption: '💁 24/7 Reception' }
];

let currentImageIndex = 0;

function openLightbox(index) {
    currentImageIndex = index;
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    
    lightboxImg.src = galleryImages[index].src;
    lightboxCaption.textContent = galleryImages[index].caption;
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeLightbox() {
    const lightbox = document.getElementById('lightbox');
    lightbox.classList.remove('active');
    document.body.style.overflow = 'auto';
}

function prevImage() {
    currentImageIndex = (currentImageIndex - 1 + galleryImages.length) % galleryImages.length;
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    lightboxImg.src = galleryImages[currentImageIndex].src;
    lightboxCaption.textContent = galleryImages[currentImageIndex].caption;
}

function nextImage() {
    currentImageIndex = (currentImageIndex + 1) % galleryImages.length;
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    lightboxImg.src = galleryImages[currentImageIndex].src;
    lightboxCaption.textContent = galleryImages[currentImageIndex].caption;
}

// Keyboard navigation for lightbox
document.addEventListener('keydown', (e) => {
    const lightbox = document.getElementById('lightbox');
    if (lightbox.classList.contains('active')) {
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') prevImage();
        if (e.key === 'ArrowRight') nextImage();
    }
});

// =====================
// FAQ Toggle Function
// =====================
function toggleFaq(element) {
    // Close other open FAQs
    document.querySelectorAll('.faq-item').forEach(item => {
        if (item !== element) {
            item.classList.remove('active');
        }
    });
    // Toggle current FAQ
    element.classList.toggle('active');
}

// =====================
// Mobile Menu Toggle
// =====================
function toggleMobileMenu() {
    const nav = document.getElementById('mainNav');
    nav.classList.toggle('mobile-open');
}

// Close mobile menu when clicking on a link
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
        document.getElementById('mainNav').classList.remove('mobile-open');
    });
});
