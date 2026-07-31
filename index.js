'use strict' 

const express = require('express'); 
const morgan = require('morgan'); 
const bodyParser = require("body-parser");
const DBerbe = require('./DBerbe'); 
const db = new DBerbe();
const PORT = process.env.PORT;
const PW = process.env.PW;
const app = express(); 
const session = require('express-session');

const handlebars = require('express-handlebars').create({
	defaultLayout: 'main',
	helpers: {
		joinBr: function (arr) {
			const Handlebars = require('handlebars');
			if (Array.isArray(arr)) {
				return new Handlebars.SafeString(arr.join('<br>'));
			}
			return arr || "Nessuna nota";
		}
	}
});

app.use(express.json());
app.use(morgan('dev')); 
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.engine('handlebars', handlebars.engine);
app.set('view engine', 'handlebars');
app.use(express.static('public'));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json()); 

// 1. Dì ad Express di fidarsi del proxy di Render (FONDAMENTALE su Render!)
app.set('trust proxy', 1);

// 2. Nella configurazione della sessione:
app.use(session({
	secret: process.env.SESSION_SECRET,
	resave: false,
	saveUninitialized: false,
	cookie: {
		// Se sei in produzione usa HTTPS, altrimenti HTTP in locale
		secure: process.env.NODE_ENV === 'production'
	}
}));

// 3. MIDDLEWARE LOCALS (Per passare 'isLoggedIn' ai file Handlebars)
app.use((req, res, next) => {
	res.locals.isLoggedIn = !!(req.session && req.session.user);
	res.locals.utente = req.session ? req.session.user : null;
	next();
});

const UTENTE_TEST = {
	username: "kumacod3",
	password: PW,
	nome: "Strega"
};

// Rotta di Login
app.post('/login', (req, res) => {
	const { username, password } = req.body;

	if (username === UTENTE_TEST.username && password === UTENTE_TEST.password) {
		// Ora req.session esiste e non darà più errore!
		req.session.user = {
			username: UTENTE_TEST.username,
			nome: UTENTE_TEST.nome
		};
		return res.redirect('/');
	}

	return res.redirect(`/?errore=1&user=${username}&pw=${password} `);
});

// Rotta di Logout
app.get('/logout', (req, res) => {
	if (req.session) {
		req.session.destroy(() => {
			res.redirect('/');
		});
	} else {
		res.redirect('/');
	}
});

// Middleware per passare lo stato di autenticazione a Handlebars
app.use((req, res, next) => {
	// Sostituisci req.session.user con il tuo sistema di autenticazione (es. Passport, JWT, Cookie, Sessioni)
	const utenteLoggato = req.session && req.session.user;

	// Rendiamo la variabile visibile in tutti i template Handlebars
	res.locals.isLoggedIn = !!utenteLoggato;
	res.locals.utente = utenteLoggato || null; // Opzionale: passa anche i dati dell'utente

	next();
});

function richiedeAutenticazione(req, res, next) {
	if (req.session && req.session.user) {
		return next(); // L'utente è loggato, può procedere
	}
	// Se non è loggato, rifiuta la richiesta
	res.status(401).json({ errore: "Azione non autorizzata. Effettua prima il login." });
}


// 1. Rotta per la pagina Home (/) - Renderizza l'elenco completo di tutte le piante
app.get('/', async (req, res) => {
	try {
		const piante = await db.getAllPiante();
		res.render('homePiante', { piante });
	} catch (err) {
		res.status(500).json({ message: err.message });
	}
});

// 2. Rotta per la pagina di dettaglio (/pianta) 
app.get('/pianta', async (req, res) => {
	try {
		// .trim() rimuove spazi vuoti accidentali dall'URL
		const identificatore = req.query.id ? req.query.id.trim() : null;

		if (!identificatore) {
			return res.status(400).send("Identificatore della pianta mancante nella richiesta.");
		}

		const pianta = await db.getPiantaSpecifica(identificatore);
		console.log("trovo: " + pianta.nome);
		if (!pianta) {
			// Aggiungiamo un log per capire esattamente cosa sta cercando nel DB se fallisce
			console.log(`Pianta non trovata nel DB per l'identificatore: "${identificatore}"`);
			return res.status(404).send("Pianta non trovata.");
		}

		res.render('dettaglioPianta', { pianta });
	} catch (err) {
		res.status(500).json({ message: err.message });
	}
});




// 1. Ottenere tutte le piante
app.get('/AllPiante', async (req, res) => {
	try {
		const piante = await db.getAllPiante();
		res.json(piante);
	} catch (err) {
		res.status(500).json({ message: err.message });
	}
});

// 2. Ottenere una specifica pianta tramite parametro nell'URL (può essere ID o Nome)
app.get('/pianta/:id', async (req, res) => {
	try {
		const identificatore = req.params.id;
		const pianta = await db.getPiantaSpecifica(identificatore);

		if (!pianta) {
			return res.status(404).json({ message: "Pianta non trovata" });
		}

		res.json(pianta);
	} catch (err) {
		res.status(500).json({ message: err.message });
	}
});

// 3. Inserire una nuova pianta nel DB (e restituisce la lista aggiornata di tutte le piante)
app.post('/INSERTpianta', richiedeAutenticazione, async (req, res) => {
	try {
		const datiPianta = req.body;

		// Salviamo la pianta e catturiamo l'oggetto appena creato restituito dal DB
		const nuovaPiantaCreata = await db.insertPianta(datiPianta);
		
		// Rispondiamo al client inviando direttamente la pianta appena creata
		res.json(nuovaPiantaCreata);
	} catch (err) {
		res.status(500).json({ "results": "none" });
	}
});

// 4. Modificare una pianta esistente (riceve anche l'immagine su Cloudinary)
// Modifica semplice dei dati (incluso il campo di testo 'immagine')
app.post('/UPDATEpianta', richiedeAutenticazione, async (req, res) => {
	try {
		const piantaAggiornata = req.body; // req.body.immagine conterrà già l'URL (o il nome file)

		await db.updatePianta(piantaAggiornata);
		const allPiante = await db.getAllPiante();
		res.json(allPiante);
	} catch (err) {
		console.error("Errore durante l'aggiornamento:", err);
		res.status(500).json({ "results": "none" });
	}
});

// Rotta per eliminare una pianta tramite query parameter (es. /REMOVEpianta?id=...)
app.delete('/REMOVEpianta', richiedeAutenticazione, async (req, res) => {
	try {
		const identificatore = req.query.id;

		if (!identificatore) {
			return res.status(400).json({ message: "Identificatore mancante nella richiesta." });
		}

		// Esegue la cancellazione nel database
		const piantaEliminata = await db.removeSinglePianta(identificatore);

		if (!piantaEliminata) {
			return res.status(404).json({ message: "Pianta non trovata, impossibile eliminare." });
		}

		// Inviamo uno status di successo al client
		res.status(200).json({ message: "Pianta eliminata correttamente." });
	} catch (err) {
		console.error("Errore nella rotta REMOVEpianta:", err);
		res.status(500).json({ message: err.message });
	}
});

//  ROTTA DI ESPORTAZIONE (Download File JSON)
app.get('/EXPORTpiante', async (req, res) => {
	try {
		const data = await db.exportPianteData();

		// Impostiamo gli header HTTP per forzare il download del file .json nel browser
		res.setHeader('Content-Type', 'application/json');
		res.setHeader('Content-Disposition', 'attachment; filename=piante_backup.json');

		// Inviamo il JSON formattato in modo leggibile (con indentazione a 2 spazi)
		res.send(JSON.stringify(data, null, 2));
	} catch (err) {
		res.status(500).json({ message: "Errore durante l'esportazione dei dati." });
	}
});

// ROTTA DI IMPORTAZIONE (Aggiunge sempre i dati al DB)
app.post('/IMPORTpiante', richiedeAutenticazione, async (req, res) => {
	try {
		const piante = req.body; // Riceve l'array di piante inviato dal client

		if (!Array.isArray(piante) || piante.length === 0) {
			return res.status(400).json({ message: "Formato dati non valido o file vuoto." });
		}

		// Inserisce le piante aggiungendole a quelle esistenti
		await db.importPianteData(piante);

		res.status(200).json({ message: "Piante aggiunte con successo!" });
	} catch (err) {
		console.error("Errore nella rotta IMPORTpiante:", err);
		res.status(500).json({ message: err.message });
	}
});


app.use((req, res) => { 
	res.status(404).send(`<h2>Uh Oh!</h2><p>Sorry ${req.url} cannot be found here</p>`); 
}); 
 
db.init()
	.then(() => { 
		app.listen(
				PORT, () => {
			console.log(`Server is running on port ${PORT}`);
		});
	}) 
	.catch(err => { 
		console.error('Problem setting up the database'); 
		console.error(err); 
	});


process.on('SIGINT', async () => {
	console.log('Chiusura del server...');
	await db.close();
	process.exit(0);
});