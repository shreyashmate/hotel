const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;
const DB_FILE = path.join(__dirname, 'db.json');
const ROOM_PRICES = {
    AC: 1499,
    'Non-AC': 999
};

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname)));
app.use(session({
    secret: 'kanak-executive-secret-key-2024',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// File-backed database
const defaultDb = {
    bookings: [],
    admin: {
        username: 'admin',
        password: hashPassword('admin123')
    },
    roomSettings: {
        acRooms: 5,
        nonAcRooms: 5,
        maintenanceDates: []
    }
};

function loadDb() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            fs.writeFileSync(DB_FILE, JSON.stringify(defaultDb, null, 2));
            return JSON.parse(JSON.stringify(defaultDb));
        }

        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw);

        return {
            bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
            admin: {
                username: parsed?.admin?.username || defaultDb.admin.username,
                password: parsed?.admin?.password || defaultDb.admin.password
            },
            roomSettings: {
                acRooms: Number.isInteger(parsed?.roomSettings?.acRooms) ? parsed.roomSettings.acRooms : defaultDb.roomSettings.acRooms,
                nonAcRooms: Number.isInteger(parsed?.roomSettings?.nonAcRooms) ? parsed.roomSettings.nonAcRooms : defaultDb.roomSettings.nonAcRooms,
                maintenanceDates: Array.isArray(parsed?.roomSettings?.maintenanceDates) ? parsed.roomSettings.maintenanceDates : []
            }
        };
    } catch (error) {
        console.error('Failed to load database file. Falling back to defaults.', error);
        return JSON.parse(JSON.stringify(defaultDb));
    }
}

function persistDb() {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    } catch (error) {
        console.error('Failed to persist database file.', error);
    }
}

const db = loadDb();

// Password hashing utility
function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

// Generate booking ID
function generateBookingId() {
    return 'KB' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 6).toUpperCase();
}

// Check room availability
function checkAvailability(roomType, checkIn, checkOut) {
    const acCount = db.roomSettings.acRooms;
    const nonAcCount = db.roomSettings.nonAcRooms;
    const maintenanceDates = db.roomSettings.maintenanceDates;

    // Check if dates are under maintenance
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    
    for (let d = new Date(checkInDate); d <= checkOutDate; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().split('T')[0];
        if (maintenanceDates.includes(dateStr)) {
            return { available: false, message: 'Room booking is closed for maintenance on ' + dateStr };
        }
    }

    // Count booked rooms for the date range
    let bookedAC = 0;
    let bookedNonAC = 0;

    db.bookings.forEach(booking => {
        if (booking.status === 'confirmed') {
            const bookingCheckIn = new Date(booking.checkIn);
            const bookingCheckOut = new Date(booking.checkOut);
            const roomsBooked = parseInt(booking.roomsRequested || 1, 10);
            
            // Check for date overlap
            if (bookingCheckIn <= checkOutDate && bookingCheckOut >= checkInDate) {
                if (booking.roomType === 'AC') bookedAC += roomsBooked;
                else if (booking.roomType === 'Non-AC') bookedNonAC += roomsBooked;
            }
        }
    });

    const totalRooms = roomType === 'AC' ? acCount : nonAcCount;
    const bookedRooms = roomType === 'AC' ? bookedAC : bookedNonAC;

    return {
        available: bookedRooms < totalRooms,
        booked: bookedRooms,
        total: totalRooms
    };
}

// API Routes

// Get room settings
app.get('/api/rooms/settings', (req, res) => {
    res.json({
        acRooms: db.roomSettings.acRooms,
        nonAcRooms: db.roomSettings.nonAcRooms,
        maintenanceDates: db.roomSettings.maintenanceDates
    });
});

// Check availability
app.post('/api/availability', (req, res) => {
    const { roomType, checkIn, checkOut } = req.body;
    
    if (!roomType || !checkIn || !checkOut) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (checkInDate < today) {
        return res.status(400).json({ error: 'Check-in date cannot be in the past' });
    }

    if (checkOutDate <= checkInDate) {
        return res.status(400).json({ error: 'Check-out date must be after check-in date' });
    }

    const availability = checkAvailability(roomType, checkIn, checkOut);
    res.json(availability);
});

// Create booking
app.post('/api/bookings', (req, res) => {
    const { guestName, mobile, roomType, checkIn, checkOut, guests, roomsRequested } = req.body;
    const roomsRequestedNum = parseInt(roomsRequested, 10);

    // Validation
    if (!guestName || !mobile || !roomType || !checkIn || !checkOut || !guests || !roomsRequested) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    if (!/^[0-9]{10}$/.test(mobile)) {
        return res.status(400).json({ error: 'Mobile number must be 10 digits' });
    }

    if (!Number.isInteger(roomsRequestedNum) || roomsRequestedNum < 1 || roomsRequestedNum > 50) {
        return res.status(400).json({ error: 'Rooms required must be between 1 and 50' });
    }

    if (!ROOM_PRICES[roomType]) {
        return res.status(400).json({ error: 'Invalid room type' });
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (checkInDate < today) {
        return res.status(400).json({ error: 'Check-in date cannot be in the past' });
    }

    if (checkOutDate <= checkInDate) {
        return res.status(400).json({ error: 'Check-out date must be after check-in date' });
    }

    const availability = checkAvailability(roomType, checkIn, checkOut);
    if (!availability.available || roomsRequestedNum > (availability.total - availability.booked)) {
        return res.status(400).json({ 
            error: 'Room not available', 
            message: `${roomType} rooms are not available for the selected dates. Available now: ${availability.total - availability.booked}/${availability.total}` 
        });
    }

    const nights = Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24));
    const roomPrice = ROOM_PRICES[roomType];
    const totalAmount = roomPrice * roomsRequestedNum * nights;

    // Create booking
    const booking = {
        id: generateBookingId(),
        guestName,
        mobile,
        roomType,
        checkIn,
        checkOut,
        guests,
        roomsRequested: roomsRequestedNum,
        roomPrice,
        totalAmount,
        status: 'confirmed',
        createdAt: new Date().toISOString()
    };
    db.bookings.push(booking);
    persistDb();
    res.json({ success: true, booking });
});

// Get all bookings (admin)
app.get('/api/bookings', (req, res) => {
    if (!req.session.adminLoggedIn) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { date, roomType, status } = req.query;
    let filteredBookings = [...db.bookings];

    if (date) {
        filteredBookings = filteredBookings.filter(b => 
            b.checkIn === date || (new Date(b.checkIn) <= new Date(date) && new Date(b.checkOut) > new Date(date))
        );
    }

    if (roomType && roomType !== 'all') {
        filteredBookings = filteredBookings.filter(b => b.roomType === roomType);
    }

    if (status && status !== 'all') {
        filteredBookings = filteredBookings.filter(b => b.status === status);
    }

    // Sort by created date descending
    filteredBookings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(filteredBookings);
});

// Update booking status
app.put('/api/bookings/:id', (req, res) => {
    if (!req.session.adminLoggedIn) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const { status } = req.body;

    const booking = db.bookings.find(b => b.id === id);
    if (!booking) {
        return res.status(404).json({ error: 'Booking not found' });
    }
    booking.status = status;
    persistDb();
    res.json({ success: true, booking });
});

// Delete booking
app.delete('/api/bookings/:id', (req, res) => {
    if (!req.session.adminLoggedIn) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const index = db.bookings.findIndex(b => b.id === id);

    if (index === -1) {
        return res.status(404).json({ error: 'Booking not found' });
    }
    db.bookings.splice(index, 1);
    persistDb();
    res.json({ success: true });
});

// Update room settings
app.put('/api/rooms/settings', (req, res) => {
    if (!req.session.adminLoggedIn) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { acRooms, nonAcRooms, maintenanceDates } = req.body;
    if (acRooms !== undefined) db.roomSettings.acRooms = parseInt(acRooms);
    if (nonAcRooms !== undefined) db.roomSettings.nonAcRooms = parseInt(nonAcRooms);
    if (maintenanceDates !== undefined) db.roomSettings.maintenanceDates = maintenanceDates;

    persistDb();
    res.json({ success: true, settings: db.roomSettings });
});

// Admin login
app.post('/api/admin/login', (req, res) => {
    const username = (req.body.username || '').trim();
    const password = String(req.body.password || '');

    const usernameMatches = username === String(db.admin.username || '').trim();
    const passwordMatches = hashPassword(password) === db.admin.password || password === db.admin.password;

    if (usernameMatches && passwordMatches) {
        req.session.adminLoggedIn = true;
        req.session.adminUsername = username;
        res.json({ success: true });
    } else {
        res.status(401).json({ error: 'Invalid credentials' });
    }
});

// Admin logout
app.post('/api/admin/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Check admin session
app.get('/api/admin/session', (req, res) => {
    if (req.session.adminLoggedIn) {
        res.json({ loggedIn: true, username: req.session.adminUsername });
    } else {
        res.json({ loggedIn: false });
    }
});

// Get dashboard stats
app.get('/api/admin/stats', (req, res) => {
    if (!req.session.adminLoggedIn) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const today = new Date().toISOString().split('T')[0];
    const thisMonth = new Date().toISOString().slice(0, 7);

    const todayBookings = db.bookings.filter(b => b.checkIn === today && b.status === 'confirmed');
    const monthBookings = db.bookings.filter(b => b.createdAt.startsWith(thisMonth) && b.status === 'confirmed');
    const totalBookings = db.bookings.filter(b => b.status === 'confirmed').length;

    res.json({
        todayBookings: todayBookings.length,
        monthBookings: monthBookings.length,
        totalBookings: totalBookings,
        availableAC: db.roomSettings.acRooms - db.bookings
            .filter(b =>
                b.roomType === 'AC' && b.status === 'confirmed' &&
                new Date(b.checkIn) <= new Date(today) && new Date(b.checkOut) > new Date(today)
            )
            .reduce((sum, booking) => sum + parseInt(booking.roomsRequested || 1, 10), 0),
        availableNonAC: db.roomSettings.nonAcRooms - db.bookings
            .filter(b =>
                b.roomType === 'Non-AC' && b.status === 'confirmed' &&
                new Date(b.checkIn) <= new Date(today) && new Date(b.checkOut) > new Date(today)
            )
            .reduce((sum, booking) => sum + parseInt(booking.roomsRequested || 1, 10), 0)
    });
});

// Serve HTML files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

app.listen(PORT, () => {
    console.log(`🏨 Kanak Executive Hotel Server running on http://localhost:${PORT}`);
});
