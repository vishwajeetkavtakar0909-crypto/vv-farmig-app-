import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Sparkles, Image as ImageIcon, Upload, Check, Camera } from 'lucide-react';
import { AI_PHOTO_LIBRARY, PhotoPreset } from '../data/aiPhotoLibrary';

interface PhotoPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect?: (url: string) => void;
  onSelectPhoto?: (url: string) => void;
  category?: 'tractor' | 'machine' | 'fruit' | 'crop' | 'vegetable' | 'dairy' | 'avatar' | 'all';
  title?: string;
}

export function PhotoPickerModal({ isOpen, onClose, onSelect, onSelectPhoto, category = 'all', title = 'Select AI Agricultural Photo' }: PhotoPickerModalProps) {
  const [activeTab, setActiveTab] = useState<'preset' | 'upload'>('preset');
  const [selectedFilter, setSelectedFilter] = useState<string>(category === 'all' ? 'all' : category);
  const [selectedUrl, setSelectedUrl] = useState<string>('');

  const [uploadError, setUploadError] = useState<string>('');

  if (!isOpen) return null;

  const filteredPresets = AI_PHOTO_LIBRARY.filter(p => {
    if (selectedFilter === 'all') return true;
    return p.category === selectedFilter;
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setUploadError('Please upload a JPG, PNG, or WEBP image file.');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setUploadError('Image is too large. Maximum size is 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && /^data:image\/(jpeg|png|webp);base64,/i.test(reader.result)) {
        setSelectedUrl(reader.result);
      } else {
        setUploadError('Invalid image format.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirm = () => {
    if (selectedUrl) {
      if (onSelect) onSelect(selectedUrl);
      if (onSelectPhoto) onSelectPhoto(selectedUrl);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.9 }}
        className="bg-white dark:bg-stone-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="p-5 border-b border-stone-200 dark:border-stone-800 flex justify-between items-center bg-stone-50 dark:bg-stone-800/50">
          <div className="flex items-center gap-2">
            <Sparkles size={20} className="text-orange-500" />
            <h3 className="font-extrabold text-stone-800 dark:text-stone-100 text-base">
              {title}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center hover:opacity-80 transition-opacity cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex p-2 bg-stone-100 dark:bg-stone-800 gap-2 border-b border-stone-200 dark:border-stone-700">
          <button
            onClick={() => setActiveTab('preset')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'preset'
                ? 'bg-white dark:bg-stone-900 text-orange-600 dark:text-orange-400 shadow-sm'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <ImageIcon size={14} /> AI Curated Photos
          </button>
          <button
            onClick={() => setActiveTab('upload')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'upload'
                ? 'bg-white dark:bg-stone-900 text-orange-600 dark:text-orange-400 shadow-sm'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <Upload size={14} /> Upload Custom Photo
          </button>
        </div>

        {/* Filter Badges */}
        {activeTab === 'preset' && (
          <div className="p-3 flex overflow-x-auto gap-2 border-b border-stone-100 dark:border-stone-800 scrollbar-none">
            {['all', 'tractor', 'machine', 'crop', 'fruit', 'vegetable', 'dairy', 'avatar'].map((f) => (
              <button
                key={f}
                onClick={() => setSelectedFilter(f)}
                className={`px-3 py-1 rounded-full text-xs font-bold capitalize transition-all cursor-pointer ${
                  selectedFilter === f
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 overflow-y-auto flex-1">
          {activeTab === 'preset' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredPresets.map((preset) => (
                <div
                  key={preset.id}
                  onClick={() => setSelectedUrl(preset.url)}
                  className={`group relative rounded-2xl overflow-hidden border-2 cursor-pointer transition-all aspect-video sm:aspect-square ${
                    selectedUrl === preset.url
                      ? 'border-orange-500 ring-2 ring-orange-500/30'
                      : 'border-stone-200 dark:border-stone-800 hover:border-orange-300'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-2.5 text-white">
                    <p className="text-[11px] font-bold leading-tight line-clamp-1">{preset.name}</p>
                    <span className="text-[9px] text-amber-200 font-medium capitalize">{preset.category}</span>
                  </div>
                  {selectedUrl === preset.url && (
                    <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-lg">
                      <Check size={14} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center space-y-4">
              <label className="border-2 border-dashed border-stone-300 dark:border-stone-700 rounded-3xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-orange-500 transition-colors bg-stone-50 dark:bg-stone-800/40">
                <div className="w-14 h-14 rounded-2xl bg-orange-100 dark:bg-orange-950/40 text-orange-600 flex items-center justify-center">
                  <Camera size={28} />
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-800 dark:text-stone-200">
                    Click to browse or take a photo
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Supports JPG, PNG, WEBP from your camera or gallery
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {uploadError && (
                <p className="text-xs font-bold text-red-600 dark:text-red-400">{uploadError}</p>
              )}

              {selectedUrl && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-stone-600 dark:text-stone-400">Photo Preview:</p>
                  <img
                    src={selectedUrl}
                    alt="Uploaded preview"
                    className="w-36 h-36 mx-auto rounded-2xl object-cover border-2 border-orange-500 shadow-md"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-stone-200 dark:border-stone-800 flex justify-between items-center bg-stone-50 dark:bg-stone-800/50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-stone-600 dark:text-stone-400 text-xs font-bold hover:underline cursor-pointer"
          >
            Cancel
          </button>
          <button
            disabled={!selectedUrl}
            onClick={handleConfirm}
            className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-amber-600 text-white text-xs font-bold rounded-xl shadow-md shadow-orange-500/20 disabled:opacity-50 transition-all cursor-pointer"
          >
            Use Selected Photo
          </button>
        </div>
      </motion.div>
    </div>
  );
}
