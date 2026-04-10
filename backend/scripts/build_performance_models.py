#!/usr/bin/env python
"""
Performance Prediction Model Training Script
============================================
Trains and compares regression models for employee performance prediction.

Models Compared:
  1. Linear Regression - baseline interpretability
  2. Random Forest Regressor - non-linear patterns, feature importance
  3. Gradient Boosting Regressor - best generalization

Dataset: Employee-Performance.csv (500 samples, 10 features → PerformanceScore target)
Expected Performance: Test R² > 0.85 (strong feature correlations: avg 0.92)

Output:
  - best_performance_model.pkl: Serialized best model
  - best_performance_model_preprocessor.pkl: Feature preprocessor
  - Model comparison metrics (R², MAE, RMSE, Cross-validation)
  - Feature importance analysis
"""

import pandas as pd
import numpy as np
import joblib
import os
from pathlib import Path
from sklearn.model_selection import train_test_split, cross_val_score, cross_validate
from sklearn.preprocessing import StandardScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score
import warnings
warnings.filterwarnings('ignore')

# Fix import for sklearn version compatibility
try:
    from sklearn.impute import SimpleImputer
except ImportError:
    from sklearn.preprocessing import SimpleImputer


class PerformanceModelBuilder:
    """Build and compare regression models for performance prediction."""
    
    def __init__(self, data_path):
        """Initialize with dataset path."""
        self.data_path = data_path
        self.df = None
        self.X_train = None
        self.X_test = None
        self.y_train = None
        self.y_test = None
        self.preprocessor = None
        self.models = {}
        self.results = {}
        
    def load_and_prepare(self):
        """Load dataset and prepare features/target."""
        print("=" * 80)
        print("PERFORMANCE MODEL TRAINING PIPELINE")
        print("=" * 80)
        print(f"\n📂 Loading dataset from: {self.data_path}")
        
        self.df = pd.read_csv(self.data_path)
        print(f"✓ Dataset loaded: {self.df.shape[0]} samples, {self.df.shape[1]} columns")
        
        # Split features and target
        X = self.df.drop(['EmployeeID', 'PerformanceScore'], axis=1)
        y = self.df['PerformanceScore']
        
        print(f"\n📊 Data split:")
        print(f"  Features (X): {X.shape}")
        print(f"  Target (y): {y.shape}")
        print(f"  Target range: [{y.min():.2f}, {y.max():.2f}]")
        print(f"  Target mean: {y.mean():.2f} (std: {y.std():.2f})")
        
        # Train-test split with stratification on target bins
        y_binned = pd.cut(y, bins=5, labels=False)
        self.X_train, self.X_test, self.y_train, self.y_test = train_test_split(
            X, y, test_size=0.2, random_state=42, stratify=y_binned
        )
        
        print(f"\n📉 Train-test split (80-20):")
        print(f"  Train: {self.X_train.shape[0]} samples")
        print(f"  Test: {self.X_test.shape[0]} samples")
        
    def build_preprocessor(self):
        """Create preprocessing pipeline."""
        print("\n🔧 Building preprocessor...")
        
        # All features are numeric
        numeric_features = self.X_train.columns.tolist()
        
        numeric_transformer = Pipeline(steps=[
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler())
        ])
        
        self.preprocessor = ColumnTransformer(
            transformers=[
                ('num', numeric_transformer, numeric_features)
            ]
        )
        
        self.preprocessor.fit(self.X_train)
        print(f"✓ Preprocessor fitted on {len(numeric_features)} numeric features")
        
    def train_models(self):
        """Train multiple regression models."""
        print("\n" + "=" * 80)
        print("TRAINING MODELS")
        print("=" * 80)
        
        X_train_processed = self.preprocessor.transform(self.X_train)
        X_test_processed = self.preprocessor.transform(self.X_test)
        
        # 1. Linear Regression
        print("\n1️⃣  Linear Regression")
        lr_model = LinearRegression()
        lr_model.fit(X_train_processed, self.y_train)
        self.models['Linear Regression'] = lr_model
        
        lr_pred_train = lr_model.predict(X_train_processed)
        lr_pred_test = lr_model.predict(X_test_processed)
        
        self.results['Linear Regression'] = {
            'model': lr_model,
            'train_r2': r2_score(self.y_train, lr_pred_train),
            'test_r2': r2_score(self.y_test, lr_pred_test),
            'test_mae': mean_absolute_error(self.y_test, lr_pred_test),
            'test_rmse': np.sqrt(mean_squared_error(self.y_test, lr_pred_test)),
            'train_pred': lr_pred_train,
            'test_pred': lr_pred_test,
        }
        
        print(f"   Train R²: {self.results['Linear Regression']['train_r2']:.4f}")
        print(f"   Test R²:  {self.results['Linear Regression']['test_r2']:.4f}")
        print(f"   Test MAE: {self.results['Linear Regression']['test_mae']:.4f}")
        print(f"   Test RMSE: {self.results['Linear Regression']['test_rmse']:.4f}")
        
        # 2. Random Forest Regressor
        print("\n2️⃣  Random Forest Regressor")
        rf_model = RandomForestRegressor(
            n_estimators=100,
            max_depth=15,
            min_samples_split=5,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1
        )
        rf_model.fit(X_train_processed, self.y_train)
        self.models['Random Forest'] = rf_model
        
        rf_pred_train = rf_model.predict(X_train_processed)
        rf_pred_test = rf_model.predict(X_test_processed)
        
        self.results['Random Forest'] = {
            'model': rf_model,
            'train_r2': r2_score(self.y_train, rf_pred_train),
            'test_r2': r2_score(self.y_test, rf_pred_test),
            'test_mae': mean_absolute_error(self.y_test, rf_pred_test),
            'test_rmse': np.sqrt(mean_squared_error(self.y_test, rf_pred_test)),
            'train_pred': rf_pred_train,
            'test_pred': rf_pred_test,
        }
        
        print(f"   Train R²: {self.results['Random Forest']['train_r2']:.4f}")
        print(f"   Test R²:  {self.results['Random Forest']['test_r2']:.4f}")
        print(f"   Test MAE: {self.results['Random Forest']['test_mae']:.4f}")
        print(f"   Test RMSE: {self.results['Random Forest']['test_rmse']:.4f}")
        
        # 3. Gradient Boosting Regressor
        print("\n3️⃣  Gradient Boosting Regressor")
        gb_model = GradientBoostingRegressor(
            n_estimators=100,
            learning_rate=0.1,
            max_depth=5,
            min_samples_split=5,
            min_samples_leaf=2,
            subsample=0.8,
            random_state=42
        )
        gb_model.fit(X_train_processed, self.y_train)
        self.models['Gradient Boosting'] = gb_model
        
        gb_pred_train = gb_model.predict(X_train_processed)
        gb_pred_test = gb_model.predict(X_test_processed)
        
        self.results['Gradient Boosting'] = {
            'model': gb_model,
            'train_r2': r2_score(self.y_train, gb_pred_train),
            'test_r2': r2_score(self.y_test, gb_pred_test),
            'test_mae': mean_absolute_error(self.y_test, gb_pred_test),
            'test_rmse': np.sqrt(mean_squared_error(self.y_test, gb_pred_test)),
            'train_pred': gb_pred_train,
            'test_pred': gb_pred_test,
        }
        
        print(f"   Train R²: {self.results['Gradient Boosting']['train_r2']:.4f}")
        print(f"   Test R²:  {self.results['Gradient Boosting']['test_r2']:.4f}")
        print(f"   Test MAE: {self.results['Gradient Boosting']['test_mae']:.4f}")
        print(f"   Test RMSE: {self.results['Gradient Boosting']['test_rmse']:.4f}")
        
    def cross_validate_models(self):
        """Perform cross-validation on models."""
        print("\n" + "=" * 80)
        print("CROSS-VALIDATION ANALYSIS")
        print("=" * 80)
        
        X_train_processed = self.preprocessor.transform(self.X_train)
        
        for model_name, model in self.models.items():
            print(f"\n🔄 {model_name}")
            
            # 5-fold cross-validation
            cv_scores = cross_val_score(
                model, X_train_processed, self.y_train,
                cv=5, scoring='r2'
            )
            
            self.results[model_name]['cv_mean'] = cv_scores.mean()
            self.results[model_name]['cv_std'] = cv_scores.std()
            
            print(f"   CV R² scores: {[f'{s:.4f}' for s in cv_scores]}")
            print(f"   Mean CV R²: {cv_scores.mean():.4f} ± {cv_scores.std():.4f}")
        
    def select_best_model(self):
        """Select best model based on test R²."""
        print("\n" + "=" * 80)
        print("MODEL COMPARISON & SELECTION")
        print("=" * 80)
        
        print("\n📊 Performance Summary:")
        print(f"{'Model':<25} {'Train R²':<12} {'Test R²':<12} {'MAE':<10} {'RMSE':<10} {'CV R² (std)':<15}")
        print("-" * 85)
        
        best_model_name = None
        best_test_r2 = -np.inf
        
        for model_name, results in sorted(self.results.items()):
            train_r2 = results['train_r2']
            test_r2 = results['test_r2']
            mae = results['test_mae']
            rmse = results['test_rmse']
            cv_mean = results.get('cv_mean', 0)
            cv_std = results.get('cv_std', 0)
            
            print(f"{model_name:<25} {train_r2:>10.4f}  {test_r2:>10.4f}  {mae:>8.4f}  {rmse:>8.4f}  {cv_mean:.4f} ± {cv_std:.4f}")
            
            if test_r2 > best_test_r2:
                best_test_r2 = test_r2
                best_model_name = model_name
        
        print("\n" + "=" * 80)
        print(f"🏆 BEST MODEL: {best_model_name} (Test R²: {best_test_r2:.4f})")
        print("=" * 80)
        
        self.best_model_name = best_model_name
        self.best_model = self.results[best_model_name]['model']
        
        return best_model_name
    
    def analyze_feature_importance(self):
        """Analyze feature importance from best model."""
        print("\n" + "=" * 80)
        print("FEATURE IMPORTANCE ANALYSIS")
        print("=" * 80)
        
        feature_names = self.X_train.columns.tolist()
        
        if self.best_model_name == 'Linear Regression':
            importances = np.abs(self.best_model.coef_)
            importances = importances / importances.sum() * 100
        else:
            importances = self.best_model.feature_importances_ * 100
        
        feature_importance = pd.DataFrame({
            'Feature': feature_names,
            'Importance': importances
        }).sort_values('Importance', ascending=False)
        
        print(f"\n📈 Top Features ({self.best_model_name}):")
        print(feature_importance.to_string(index=False))
        
        return feature_importance
    
    def save_models(self):
        """Save best model and preprocessor."""
        print("\n" + "=" * 80)
        print("SAVING MODELS")
        print("=" * 80)
        
        model_dir = Path(__file__).parent.parent / 'models'
        model_dir.mkdir(exist_ok=True)
        
        # Save best model
        model_path = model_dir / 'best_performance_model.pkl'
        joblib.dump(self.best_model, model_path)
        print(f"✓ Model saved to: {model_path}")
        
        # Save preprocessor
        preprocessor_path = model_dir / 'best_performance_model_preprocessor.pkl'
        joblib.dump(self.preprocessor, preprocessor_path)
        print(f"✓ Preprocessor saved to: {preprocessor_path}")
        
        # Save model metadata
        metadata = {
            'model_name': self.best_model_name,
            'test_r2': self.results[self.best_model_name]['test_r2'],
            'test_mae': self.results[self.best_model_name]['test_mae'],
            'test_rmse': self.results[self.best_model_name]['test_rmse'],
            'cv_mean': self.results[self.best_model_name].get('cv_mean', 0),
            'cv_std': self.results[self.best_model_name].get('cv_std', 0),
        }
        
        metadata_path = model_dir / 'best_performance_model_metadata.pkl'
        joblib.dump(metadata, metadata_path)
        print(f"✓ Metadata saved to: {metadata_path}")
    
    def run(self):
        """Execute full pipeline."""
        self.load_and_prepare()
        self.build_preprocessor()
        self.train_models()
        self.cross_validate_models()
        best_model = self.select_best_model()
        self.analyze_feature_importance()
        self.save_models()
        
        print("\n" + "=" * 80)
        print("✅ TRAINING COMPLETE - Performance Model Ready for Deployment")
        print("=" * 80 + "\n")


if __name__ == '__main__':
    import sys
    
    # Dataset path
    data_path = Path(__file__).parent.parent / 'datasets' / 'Employee-Performance.csv'
    
    if not data_path.exists():
        print(f"❌ Dataset not found: {data_path}")
        print("Run: python scripts/generate_performance_dataset.py")
        sys.exit(1)
    
    # Build models
    builder = PerformanceModelBuilder(str(data_path))
    builder.run()
