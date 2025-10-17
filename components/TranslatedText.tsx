import React, { useEffect, useState } from 'react';
import { Text, TextProps, ActivityIndicator, View } from 'react-native';
import { useLanguage } from '../lib/LanguageContext';

interface TranslatedTextProps extends TextProps {
  children: string;
  showLoadingIndicator?: boolean;
}

const TranslatedText: React.FC<TranslatedTextProps> = ({ 
  children, 
  showLoadingIndicator = true, 
  ...props 
}) => {
  const { translate } = useLanguage();
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const translateText = async () => {
      setIsLoading(true);
      if (typeof children === 'string') {
        try {
          const translated = await translate(children);
          setTranslatedText(translated);
        } catch (error) {
          console.error('Translation error:', error);
          setTranslatedText(children); // Fallback to original text
        } finally {
          setIsLoading(false);
        }
      } else {
        setTranslatedText(children);
        setIsLoading(false);
      }
    };

    translateText();
  }, [children, translate]);

  if (isLoading && showLoadingIndicator) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ActivityIndicator size="small" />
        <Text {...props} style={[props.style, { opacity: 0.5 }]}>
          {children}
        </Text>
      </View>
    );
  }

  return <Text {...props}>{translatedText || children}</Text>;
};

export default TranslatedText;
