import React, { useState, useEffect } from 'react';
import { FileText, Upload, CheckCircle, Clock, X, LogOut, TrendingUp, FileCheck, Image, File } from 'lucide-react';

const EGEDevisSaaS = () => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [activeTab, setActiveTab] = useState('create');
  const [devis, setDevis] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState(null);

  const [devisForm, setDevisForm] = useState({
    clientName: '',
    clientAddress: '',
    projectDescription: '',
    surface: '',
    additionalInfo: '',
    files: []
  });

  const tarifs = {
    terrassement: 45,
    fondations: 65,
    reseaux_eau: 80,
    reseaux_elec: 95,
    voirie: 55,
    assainissement: 70
  };

  useEffect(() => {
    if (currentUser) {
      loadDevis();
    }
  }, [currentUser]);

  const loadDevis = async () => {
    try {
      const result = await window.storage.list('devis:', true);
      if (result && result.keys) {
        const allDevis = await Promise.all(
          result.keys.map(async (key) => {
            const data = await window.storage.get(key, true);
            return data ? JSON.parse(data.value) : null;
          })
        );
        setDevis(allDevis.filter(d => d !== null).sort((a, b) => 
          new Date(b.createdAt) - new Date(a.createdAt)
        ));
      }
    } catch (error) {
      console.error('Erreur chargement devis:', error);
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    const { username, password } = loginForm;
    
    if (username === 'christophelegouallec' && password === 'christophe2211') {
      setCurrentUser({ username, role: 'admin', name: 'Christophe Le Gouallec' });
      showNotification('Connexion réussie - Mode Administrateur', 'success');
    } else if (username === 'EGE' && password === 'gemmaDevis') {
      setCurrentUser({ username, role: 'user', name: 'Utilisateur EGE' });
      showNotification('Connexion réussie', 'success');
    } else {
      showNotification('Identifiants incorrects', 'error');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setLoginForm({ username: '', password: '' });
    setActiveTab('create');
  };

  const showNotification = (message, type) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files);
    const filePromises = files.map(file => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          resolve({
            name: file.name,
            type: file.type,
            data: e.target.result,
            size: file.size
          });
        };
        reader.readAsDataURL(file);
      });
    });

    Promise.all(filePromises).then(loadedFiles => {
      setDevisForm(prev => ({
        ...prev,
        files: [...prev.files, ...loadedFiles]
      }));
    });
  };

  const removeFile = (index) => {
    setDevisForm(prev => ({
      ...prev,
      files: prev.files.filter((_, i) => i !== index)
    }));
  };

  const generateDevisWithAI = async () => {
    setLoading(true);
    try {
      const prompt = `Tu es un expert en devis de terrassement et réseaux pour l'entreprise EGE.
INFORMATIONS PROJET:
- Client: ${devisForm.clientName}
- Adresse: ${devisForm.clientAddress}
- Description: ${devisForm.projectDescription}
- Surface estimée: ${devisForm.surface} m²
- Informations complémentaires: ${devisForm.additionalInfo || 'Aucune'}
TARIFS EGE (prix au m²):
- Terrassement: ${tarifs.terrassement}€/m²
- Fondations: ${tarifs.fondations}€/m²
- Réseaux eau: ${tarifs.reseaux_eau}€/m²
- Réseaux électriques: ${tarifs.reseaux_elec}€/m²
- Voirie: ${tarifs.voirie}€/m²
- Assainissement: ${tarifs.assainissement}€/m²
${devisForm.files.length > 0 ? `Documents fournis: ${devisForm.files.map(f => f.name).join(', ')}` : ''}
TÂCHE:
Analyse le projet et génère un devis détaillé en JSON avec cette structure exacte:
{
  "items": [
    {
      "description": "Description du poste",
      "quantity": nombre,
      "unit": "unité (m², ml, u, etc.)",
      "unitPrice": prix_unitaire,
      "total": total
    }
  ],
  "subtotal": sous_total,
  "tva": montant_tva,
  "total": total_ttc,
  "notes": ["Note technique 1", "Note technique 2"],
  "duration": "Durée estimée des travaux"
}
Sois précis, professionnel et adapte le devis selon les informations fournies.`;

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 4000,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      const data = await response.json();
      const aiResponse = data.content[0].text;
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      const devisData = jsonMatch ? JSON.parse(jsonMatch[0]) : null;

      if (!devisData) throw new Error('Impossible de générer le devis');

      const newDevis = {
        id: `DEV-${Date.now()}`,
        clientName: devisForm.clientName,
        clientAddress: devisForm.clientAddress,
        projectDescription: devisForm.projectDescription,
        surface: devisForm.surface,
        additionalInfo: devisForm.additionalInfo,
        files: devisForm.files.map(f => ({ name: f.name, type: f.type })),
        ...devisData,
        createdBy: currentUser.name,
        createdAt: new Date().toISOString(),
        status: currentUser.role === 'admin' ? 'validated' : 'pending'
      };

      await window.storage.set(`devis:${newDevis.id}`, JSON.stringify(newDevis), true);
      showNotification('Devis généré avec succès!', 'success');

      setDevisForm({
        clientName: '',
        clientAddress: '',
        projectDescription: '',
        surface: '',
        additionalInfo: '',
        files: []
      });

      await loadDevis();
      setActiveTab(currentUser.role === 'admin' ? 'validated' : 'pending');

    } catch (error) {
      console.error('Erreur:', error);
      showNotification('Erreur lors de la génération du devis', 'error');
    } finally {
      setLoading(false);
    }
  };

  const validateDevis = async (devisId) => {
    try {
      const devisToValidate = devis.find(d => d.id === devisId);
      if (devisToValidate) {
        devisToValidate.status = 'validated';
        devisToValidate.validatedAt = new Date().toISOString();
        devisToValidate.validatedBy = currentUser.name;
        await window.storage.set(`devis:${devisId}`, JSON.stringify(devisToValidate), true);
        await loadDevis();
        showNotification('Devis validé avec succès', 'success');
      }
    } catch (error) {
      showNotification('Erreur lors de la validation', 'error');
    }
  };

  const rejectDevis = async (devisId) => {
    try {
      const devisToReject = devis.find(d => d.id === devisId);
      if (devisToReject) {
        devisToReject.status = 'rejected';
        devisToReject.rejectedAt = new Date().toISOString();
        devisToReject.rejectedBy = currentUser.name;
        await window.storage.set(`devis:${devisId}`, JSON.stringify(devisToReject), true);
        await loadDevis();
        showNotification('Devis rejeté', 'success');
      }
    } catch (error) {
      showNotification('Erreur lors du rejet', 'error');
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-950 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8">
          <div className="text-center mb-8">
            <div className="inline-block bg-blue-600 text-white p-4 rounded-full mb-4">
              <FileText size={48} />
            </div>
            <h1 className="text-3xl font-bold text-gray-800 mb-2">EGE Devis</h1>
            <p className="text-gray-600">Système de devis intelligent</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Nom d'utilisateur</label>
              <input type="text" value={loginForm.username} onChange={(e) => setLoginForm(prev => ({ ...prev, username: e.target.value }))} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Mot de passe</label>
              <input type="password" value={loginForm.password} onChange={(e) => setLoginForm(prev => ({ ...prev, password: e.target.value }))} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
            </div>
            <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors shadow-lg">Se connecter</button>
          </form>
          <div className="mt-6 text-center text-sm text-gray-500">
            <p>Terrassement & Réseaux</p>
          </div>
        </div>
      </div>
    );
  }

  // Dashboard
  const pendingDevis = devis.filter(d => d.status === 'pending');
  const validatedDevis = devis.filter(d => d.status === 'validated');

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Notification */}
      {notification && (
        <div className={`fixed top-4 right-4 z-50 px-6 py-4 rounded-lg shadow-lg flex items-center space-x-3 ${notification.type === 'success' ? 'bg-green-500' : 'bg-red-500'} text-white`}>
          {notification.type === 'success' ? <CheckCircle size={20} /> : <X size={20} />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center space-x-4">
            <div className="bg-blue-600 text-white p-3 rounded-lg">
              <FileText size={32} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-800">EGE Devis</h1>
              <p className="text-sm text-gray-600">Terrassement & Réseaux</p>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-right">
              <p className="text-sm font-medium text-gray-800">{currentUser.name}</p>
              <p className="text-xs text-gray-500">{currentUser.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</p>
            </div>
            <button onClick={handleLogout} className="flex items-center space-x-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors">
              <LogOut size={18} />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      {/* Stats */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 flex justify-between items-center">
          <div>
            <p className="text-sm text-gray-600 mb-1">En attente</p>
            <p className="text-3xl font-bold text-orange-600">{pendingDevis.length}</p>
          </div>
          <div className="bg-orange-100 p-3 rounded-lg">
            <Clock size={32} className="text-orange-600" />
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 flex justify-between items-center">
          <div>
            <p className="text-sm text-gray-600 mb-1">Validés</p>
            <p className="text-3xl font-bold text-green-600">{validatedDevis.length}</p>
          </div>
          <div className="bg-green-100 p-3 rounded-lg">
            <CheckCircle size={32} className="text-green-600" />
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 flex justify-between items-center">
          <div>
            <p className="text-sm text-gray-600 mb-1">Total</p>
            <p className="text-3xl font-bold text-blue-600">{devis.length}</p>
          </div>
          <div className="bg-blue-100 p-3 rounded-lg">
            <TrendingUp size={32} className="text-blue-600" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-t-xl shadow-sm border border-b-0 border-gray-200 flex space-x-1 p-2">
          <button onClick={() => setActiveTab('create')} className={`flex-1 px-6 py-3 rounded-lg font-medium transition-colors ${activeTab === 'create' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}>Créer un devis</button>
          {currentUser.role === 'admin' && (
            <button onClick={() => setActiveTab('pending')} className={`flex-1 px-6 py-3 rounded-lg font-medium transition-colors ${activeTab === 'pending' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}>En attente ({pendingDevis.length})</button>
          )}
          <button onClick={() => setActiveTab('validated')} className={`flex-1 px-6 py-3 rounded-lg font-medium transition-colors ${activeTab === 'validated' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}>{currentUser.role === 'admin' ? 'Validés' : 'Mes devis'} ({validatedDevis.length})</button>
        </div>

        {/* Content */}
        <div className="bg-white rounded-b-xl shadow-sm border border-gray-200 p-6 mb-8">
          {/* Create tab */}
          {activeTab === 'create' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">Nouveau devis</h2>
              {/* Form inputs ... (identique à ton code précédent) */}
            </div>
          )}

          {/* Pending tab */}
          {activeTab === 'pending' && currentUser.role === 'admin' && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">Devis en attente de validation</h2>
              {/* Liste des pendingDevis ... */}
            </div>
          )}

          {/* Validated tab */}
          {activeTab === 'validated' && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">{currentUser.role === 'admin' ? 'Devis validés' : 'Mes devis'}</h2>
              {validatedDevis.length === 0 ? (
                <div className="text-center py-12">
                  <FileCheck size={64} className="mx-auto text-gray-300 mb-4" />
                  <p className="text-gray-500">Aucun devis validé</p>
                </div>
              ) : validatedDevis.map(d => (
                <div key={d.id} className="bg-gray-50 rounded-lg p-6 border border-gray-200">
                  {/* Contenu devis validé complet */}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-6 mt-8 text-center text-sm text-gray-600">
        <p className="font-semibold text-gray-800 mb-1">EGE - Entreprise de Terrassement & Réseaux</p>
        <p>Système de devis intelligent avec IA • © 2025 Tous droits réservés</p>
      </footer>
    </div>
  );
};

export default EGEDevisSaaS;
