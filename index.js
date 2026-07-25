'use strict' 

const express = require('express'); 
const morgan = require('morgan'); 
const bodyParser = require("body-parser");
const DBerbe = require('./DBerbe'); 
const db = new DBerbe();
const PORT = process.env.PORT;
const app = express(); 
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
app.post('/INSERTpianta', async (req, res) => {
	try {
		const datiPianta = req.body;

		// Salviamo la pianta e catturiamo l'oggetto appena creato restituito dal DB
		const nuovaPiantaCreata = await db.insertPianta(datiPianta);
		console.log("nUOVO ID: " + nuovaPiantaCreata._id);
		// Rispondiamo al client inviando direttamente la pianta appena creata
		res.json(nuovaPiantaCreata);
	} catch (err) {
		res.status(500).json({ "results": "none" });
	}
});

// 4. Modificare una pianta esistente (riceve l'intero oggetto nel body e restituisce la lista aggiornata)
app.post('/UPDATEpianta', async (req, res) => {
	try {
		const piantaAggiornata = req.body;

		await db.updatePianta(piantaAggiornata);
		const allPiante = await db.getAllPiante();
		res.json(allPiante);
	} catch (err) {
		res.status(500).json({ "results": "none" });
	}
});

// Rotta per eliminare una pianta tramite query parameter (es. /REMOVEpianta?id=...)
app.delete('/REMOVEpianta', async (req, res) => {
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
app.post('/IMPORTpiante', async (req, res) => {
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