const cloudinary = require('cloudinary').v2;
const fs = require('fs');

// Check if credentials are placeholders or set
const isConfigured = 
  process.env.CLOUDINARY_CLOUD_NAME && 
  process.env.CLOUDINARY_CLOUD_NAME !== '' &&
  process.env.CLOUDINARY_API_KEY && 
  process.env.CLOUDINARY_API_KEY !== '';

if (isConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

/**
 * Uploads a local file to Cloudinary
 * @param {string} localFilePath - Path to local file
 * @param {string} folder - Target folder in Cloudinary
 * @returns {Promise<string>} - The remote URL if successful, otherwise null (requiring local fallback)
 */
const uploadToCloudinary = async (localFilePath, folder = 'baraton_connect') => {
  if (!isConfigured) {
    console.log('[Cloudinary] Using local file path fallback (Cloudinary not fully configured).');
    return null;
  }
  
  try {
    const result = await cloudinary.uploader.upload(localFilePath, {
      folder: folder,
      resource_type: 'auto'
    });
    // Remove local temporary file
    fs.unlinkSync(localFilePath);
    return result.secure_url;
  } catch (error) {
    console.error('[Cloudinary] Upload failed, falling back to local file. Error:', error.message);
    return null;
  }
};

module.exports = {
  uploadToCloudinary,
  isConfigured
};
