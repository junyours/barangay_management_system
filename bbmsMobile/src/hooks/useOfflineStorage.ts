import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface OfflineItem {
  id: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data: any;
  timestamp: string;
  retryCount: number;
}

export const useOfflineStorage = () => {
  const [queue, setQueue] = useState<OfflineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadQueue();
  }, []);

  const loadQueue = async () => {
    try {
      const queueString = await AsyncStorage.getItem('offline_queue');
      if (queueString) {
        setQueue(JSON.parse(queueString));
      }
    } catch (error) {
      console.error('Error loading offline queue:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const addToQueue = async (item: Omit<OfflineItem, 'id' | 'timestamp' | 'retryCount'>) => {
    try {
      const newItem: OfflineItem = {
        ...item,
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        retryCount: 0,
      };
      const updatedQueue = [...queue, newItem];
      await AsyncStorage.setItem('offline_queue', JSON.stringify(updatedQueue));
      setQueue(updatedQueue);
      return newItem;
    } catch (error) {
      console.error('Error adding to offline queue:', error);
      throw error;
    }
  };

  const removeFromQueue = async (id: string) => {
    try {
      const updatedQueue = queue.filter((item) => item.id !== id);
      await AsyncStorage.setItem('offline_queue', JSON.stringify(updatedQueue));
      setQueue(updatedQueue);
    } catch (error) {
      console.error('Error removing from offline queue:', error);
      throw error;
    }
  };

  const clearQueue = async () => {
    try {
      await AsyncStorage.removeItem('offline_queue');
      setQueue([]);
    } catch (error) {
      console.error('Error clearing offline queue:', error);
      throw error;
    }
  };

  const incrementRetryCount = async (id: string) => {
    try {
      const updatedQueue = queue.map((item) => {
        if (item.id === id) {
          return { ...item, retryCount: item.retryCount + 1 };
        }
        return item;
      });
      await AsyncStorage.setItem('offline_queue', JSON.stringify(updatedQueue));
      setQueue(updatedQueue);
    } catch (error) {
      console.error('Error incrementing retry count:', error);
      throw error;
    }
  };

  const getPendingItems = () => {
    return queue;
  };

  const getItemCount = () => {
    return queue.length;
  };

  return {
    queue,
    isLoading,
    addToQueue,
    removeFromQueue,
    clearQueue,
    incrementRetryCount,
    getPendingItems,
    getItemCount,
  };
};

export default useOfflineStorage;