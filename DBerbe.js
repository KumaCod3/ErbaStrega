const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const PiantaSchema = new mongoose.Schema({
	nome: {
		type: String,
		required: true,
		trim: true
	},
	immagine: {
		type: String,
		required: true,
		trim: true // Conterrà il nome del file, es. "rosmarino.jpg"
	},
	stagione: [{
		type: String,
		enum: ['Primavera', 'Estate', 'Autunno', 'Inverno'],
		required: true
	}],
	usi: [{
		type: String,
		enum: ['cibo', 'medicina', 'profumo'],
		required: true
	}],
	parti: [{
		type: String,
		enum: ['radice', 'foglie', 'fiori', 'frutti', 'semi'],
		required: true
	}],
	descrizione: {
		type: String,
		required: true
	}
}, {
	timestamps: true // Opzionale: aggiunge automaticamente createdAt e updatedAt
});

const Pianta = mongoose.model('Pianta', PiantaSchema, 'Piante');

class DBerbe {
	constructor() {
		this.dbUrl = process.env.MONGODB_URI;
	}

	async init() {
		try {
			await mongoose.connect(this.dbUrl, {
				serverSelectionTimeoutMS: 5000 
			});
			console.log('Connesso a MongoDB tramite Mongoose!');
		} catch (err) {
			console.error('Errore di connessione a MongoDB:', err);
			throw err;
		}
	}


	// 1. Ottenere tutte le piante
	async getAllPiante() {
		try {
			const piante = await Pianta.find()
				.sort({ nome: 1 }) // Le ordina alfabeticamente per nome
				.lean(); // Rende la query molto più leggera restituendo oggetti JS nativi
			return piante;
		} catch (err) {
			console.error("C'è stato un problema con l'estrazione delle piante:", err);
			throw err;
		}
	}

	// 2. Ottenere una specifica pianta (cerca sia per ID che per Nome esatto)
	async getPiantaSpecifica(identificatore) {
		try {
			let pianta = null;

			pianta = await Pianta.findById(identificatore).lean();
				console.log("uno: " + pianta.nome);

			// Se non è un ID o se non ha trovato nulla con quell'ID, prova a cercare per nome
			if (!pianta) {
				pianta = await Pianta.findOne({ nome: identificatore }).lean();
			}

			return pianta;
		} catch (err) {
			console.error("Errore durante la ricerca della pianta:", err);
			throw err;
		}
	}

	// 3. Inserire una nuova pianta nel DB
	async  insertPianta(datiPianta) {
		try {
			const nuovaPianta = new Pianta(datiPianta);
			const piantaSalvata = await nuovaPianta.save();
			return piantaSalvata;
		} catch (err) {
			console.error("Errore durante l'inserimento della nuova pianta:", err);
			throw err;
		}
	}

	// 4. Modificare una pianta esistente (passando l'intero oggetto)
	async  updatePianta(piantaAggiornata) {
		try {
			// Estraiamo l'ID dall'oggetto per usarlo nella ricerca
			const { _id, ...datiDaAggiornare } = piantaAggiornata;

			if (!_id) {
				throw new Error("Impossibile aggiornare: l'oggetto pianta deve contenere un campo _id valido.");
			}

			// findByIdAndUpdate aggiorna il documento. 
			// { new: true } restituisce la pianta modificata anziché quella vecchia.
			// { runValidators: true } assicura che i controlli enum (stagioni, usi, parti) vengano rispettati anche in fase di modifica.
			const piantaModificata = await Pianta.findByIdAndUpdate(
				_id,
				datiDaAggiornare,
				{ new: true, runValidators: true }
			);

			return piantaModificata;
		} catch (err) {
			console.error("Errore durante la modifica della pianta:", err);
			throw err;
		}
	}

	// Funzione per eliminare una specifica pianta dal DB
	async  removeSinglePianta(identificatore) {
		try {
			let item = null;

			const idString = String(identificatore).trim();

			// 1. Prova prima a cancellare usando l'ID (se stringa esadecimale di 24 caratteri)
			if (idString.match(/^[0-9a-fA-F]{24}$/)) {
				item = await Pianta.findByIdAndDelete(idString);
			}

			// 2. Se non era un ID o non ha trovato nulla, tenta la cancellazione per nome
			if (!item) {
				item = await Pianta.findOneAndDelete({ nome: idString });
			}

			return item;
		} catch (err) {
			console.error("Errore durante l'eliminazione della pianta nel DB:", err);
			throw err;
		}
	}

	// EXPORT: Recupera tutte le piante in formato JSON puro
	async exportPianteData() {
		try {
			// .lean() è fondamentale qui per avere JSON pulito senza metadati Mongoose
			return await Pianta.find().lean();
		} catch (err) {
			console.error("Errore nell'estrazione dei dati per Export:", err);
			throw err;
		}
	}

	// IMPORT: Inserisce un array di piante nel database
	// IMPORT: Aggiunge sempre le piante ricevute a quelle già presenti nel DB
	async importPianteData(arrayPiante) {
		try {
			// Rimuoviamo il campo _id se presente nel JSON importato, 
			// così MongoDB assegnerà automaticamente un nuovo ID unico a ciascuna pianta
			const pianteSanificate = arrayPiante.map(pianta => {
				const { _id, ...resto } = pianta;
				return resto;
			});

			// insertMany inserisce l'intero array di piante nel DB in un'unica operazione
			return await Pianta.insertMany(pianteSanificate);
		} catch (err) {
			console.error("Errore durante l'importazione delle piante nel DB:", err);
			throw err;
		}
	}


	
	//  ----------  FINE  -----------
	async close() {
		try {
			await mongoose.disconnect();
			console.log('Disconnesso da MongoDB.');
		} catch (err) {
			console.error('Errore durante la disconnessione da MongoDB:', err);
		}
	}
}

module.exports = DBerbe;

