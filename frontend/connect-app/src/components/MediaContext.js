// src/context/MediaContext.js
import React, { createContext, useState, useCallback, useRef } from "react";
import { getMedia, getMessage } from "../api/database";

export const MediaContext = createContext();

export const MediaProvider = ({ children }) => {
  const [photos, setPhotos] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);

  const fetchMediaData = useCallback(async () => {
    if (hasLoadedRef.current) return; // Prevent multiple calls
    
    setLoading(true);
    setError(null);
    try {
      // Fetch photos/media
      const resMedia = await getMedia();
      console.log("MediaContext: API response:", resMedia);
      console.log("MediaContext: API data structure:", resMedia.data);
      
      if (resMedia.status === 200) {
        console.log("MediaContext: Setting photos with:", resMedia.data.media);
        setPhotos(resMedia.data.media || []);
      } else {
        setError("Failed to load media");
      }

      // Fetch messages
      const resMessages = await getMessage();
      if (resMessages.status === 200) {
        setMessages(resMessages.data.messages || []);
      } else {
        setError("Failed to load messages");
      }
      
      hasLoadedRef.current = true;
    } catch (err) {
      console.error("Media fetch error:", err);
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <MediaContext.Provider value={{ 
      photos, 
      messages, 
      fetchMediaData, 
      loading, 
      error 
    }}>
      {children}
    </MediaContext.Provider>
  );
};

export const useMedia = () => React.useContext(MediaContext);